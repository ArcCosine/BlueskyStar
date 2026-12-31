import fs from 'fs';
import path from 'path';
import * as ort from 'onnxruntime-web';
import { env, pipeline, RawImage } from '@huggingface/transformers';
import type { RankingSnapshot } from '../../src/types/ranking';

const CACHE_ROOT = path.resolve(process.cwd(), '.cache/models');
const HF_CACHE_DIR = path.join(CACHE_ROOT, 'hf');
const ANIME_RATING_MODEL_URL =
  'https://huggingface.co/deepghs/anime_rating/resolve/main/mobilenetv3_sce_dist/model.onnx';
const ANIME_RATING_MODEL_PATH = path.join(CACHE_ROOT, 'anime_rating_mobilenetv3.onnx');
const NSFW_MODEL_ID = 'onnx-community/nsfw-classifier-ONNX';

const ANIME_INPUT_SIZE = 384;

// Stage 1 thresholds (onnx-community/nsfw-classifier-ONNX: drawings, hentai, neutral, porn, sexy)
const THRESHOLD_PORN = 0.55;
const THRESHOLD_HENTAI = 0.65;
const THRESHOLD_SEXY = 0.55;
const THRESHOLD_DRAWINGS_FOR_STAGE2 = 0.7;

// Stage 2 thresholds (deepghs/anime_rating mobilenetv3_sce_dist: safe, r15, r18)
const THRESHOLD_ANIME_R18 = 0.55;
const THRESHOLD_ANIME_R15 = 0.75;
const THRESHOLD_ANIME_COMBINED = 0.8;

type DetectedLabel = 'auto-sexual' | 'auto-suggestive' | null;

interface Stage1Scores {
  drawings: number;
  hentai: number;
  neutral: number;
  porn: number;
  sexy: number;
}

function softmax(arr: Float32Array): number[] {
  const max = Math.max(...arr);
  const exps = Array.from(arr, (x) => Math.exp(x - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

async function ensureAnimeRatingModel(): Promise<string> {
  if (fs.existsSync(ANIME_RATING_MODEL_PATH)) {
    return ANIME_RATING_MODEL_PATH;
  }
  fs.mkdirSync(CACHE_ROOT, { recursive: true });
  console.log('[nsfw] Downloading deepghs/anime_rating (mobilenetv3_sce_dist)...');
  const res = await fetch(ANIME_RATING_MODEL_URL, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to download anime_rating ONNX model: HTTP ${res.status}`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  fs.writeFileSync(ANIME_RATING_MODEL_PATH, buf);
  console.log(`[nsfw] Cached anime_rating model (${(buf.byteLength / 1024 / 1024).toFixed(1)} MB)`);
  return ANIME_RATING_MODEL_PATH;
}

async function preprocessForAnimeRating(image: RawImage): Promise<ort.Tensor> {
  const rgb = image.rgb();
  const resized = await rgb.resize(ANIME_INPUT_SIZE, ANIME_INPUT_SIZE);
  const data = resized.data;
  const planeSize = ANIME_INPUT_SIZE * ANIME_INPUT_SIZE;
  const float32 = new Float32Array(3 * planeSize);
  for (let i = 0; i < planeSize; i++) {
    float32[i] = data[i * 3] / 255;
    float32[planeSize + i] = data[i * 3 + 1] / 255;
    float32[planeSize * 2 + i] = data[i * 3 + 2] / 255;
  }
  return new ort.Tensor('float32', float32, [1, 3, ANIME_INPUT_SIZE, ANIME_INPUT_SIZE]);
}

async function runAnimeRating(
  session: ort.InferenceSession,
  image: RawImage
): Promise<{ safe: number; r15: number; r18: number }> {
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const tensor = await preprocessForAnimeRating(image);
  const outputs = await session.run({ [inputName]: tensor });
  const raw = outputs[outputName].data as Float32Array;
  const sum = raw[0] + raw[1] + raw[2];
  const probs =
    Math.abs(sum - 1) < 0.05 && raw[0] >= 0 && raw[1] >= 0 && raw[2] >= 0
      ? [raw[0], raw[1], raw[2]]
      : softmax(raw);
  return {
    safe: probs[0] ?? 0,
    r15: probs[1] ?? 0,
    r18: probs[2] ?? 0,
  };
}

function parseStage1Scores(results: Array<{ label: string; score: number }>): Stage1Scores {
  const scores: Stage1Scores = {
    drawings: 0,
    hentai: 0,
    neutral: 0,
    porn: 0,
    sexy: 0,
  };
  for (const item of results) {
    const key = item.label.toLowerCase() as keyof Stage1Scores;
    if (key in scores) {
      scores[key] = item.score;
    }
  }
  return scores;
}

export async function applyLocalSensitiveImageDetection(
  snapshots: RankingSnapshot[]
): Promise<number> {
  if (process.env.SKIP_LOCAL_NSFW === '1') {
    console.log('[nsfw] Skipped local ONNX image detection (SKIP_LOCAL_NSFW=1)');
    return 0;
  }

  // Collect unique unlabeled media URLs across all snapshots
  const urlsToCheck = new Set<string>();
  for (const snapshot of snapshots) {
    for (const post of snapshot.posts) {
      if (post.media?.url && post.labels.length === 0) {
        urlsToCheck.add(post.media.url);
      }
    }
  }

  if (urlsToCheck.size === 0) {
    return 0;
  }

  console.log(`[nsfw] Running local ONNX sensitive image detection on ${urlsToCheck.size} unique images...`);
  const t0 = Date.now();

  fs.mkdirSync(HF_CACHE_DIR, { recursive: true });
  env.cacheDir = HF_CACHE_DIR;
  env.allowLocalModels = false;

  let stage1Classifier: Awaited<ReturnType<typeof pipeline<'image-classification'>>> | null = null;
  let stage2Session: ort.InferenceSession | null = null;
  const detectedByUrl = new Map<string, DetectedLabel>();

  try {
    stage1Classifier = await pipeline('image-classification', NSFW_MODEL_ID, {
      dtype: 'q8',
    });

    for (const url of urlsToCheck) {
      try {
        const image = await RawImage.fromURL(url);
        const rawResults = (await stage1Classifier(image, {
          top_k: 5,
        })) as Array<{ label: string; score: number }>;
        const s1 = parseStage1Scores(rawResults);

        let detected: DetectedLabel = null;
        if (s1.porn >= THRESHOLD_PORN || s1.hentai >= THRESHOLD_HENTAI) {
          detected = 'auto-sexual';
        } else if (s1.sexy >= THRESHOLD_SEXY) {
          detected = 'auto-suggestive';
        } else if (s1.drawings >= THRESHOLD_DRAWINGS_FOR_STAGE2) {
          // Stage 2: Anime illustration exposure/rating check
          if (!stage2Session) {
            const modelPath = await ensureAnimeRatingModel();
            stage2Session = await ort.InferenceSession.create(modelPath);
          }
          const s2 = await runAnimeRating(stage2Session, image);
          if (s2.r18 >= THRESHOLD_ANIME_R18) {
            detected = 'auto-sexual';
          } else if (
            s2.r15 >= THRESHOLD_ANIME_R15 ||
            s2.r15 + s2.r18 >= THRESHOLD_ANIME_COMBINED
          ) {
            detected = 'auto-suggestive';
          }
        }

        detectedByUrl.set(url, detected);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[nsfw] Failed to inspect image ${url}: ${msg}`);
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[nsfw] Local ONNX detection failed (continuing without AI labels): ${msg}`);
    return 0;
  } finally {
    if (stage1Classifier) {
      await stage1Classifier.dispose();
    }
    if (stage2Session) {
      await stage2Session.release();
    }
  }

  let newlyLabeledCount = 0;
  for (const snapshot of snapshots) {
    for (const post of snapshot.posts) {
      if (!post.media?.url || post.labels.length > 0) continue;
      const detected = detectedByUrl.get(post.media.url);
      if (detected) {
        post.labels = [detected];
        newlyLabeledCount += 1;
      }
    }
  }

  const flaggedUrls = Array.from(detectedByUrl.values()).filter(Boolean).length;
  console.log(
    `[nsfw] Finished in ${Date.now() - t0}ms: flagged ${flaggedUrls}/${urlsToCheck.size} unique images (${newlyLabeledCount} snapshot entries updated)`
  );

  return flaggedUrls;
}
