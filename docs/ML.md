# Machine learning

## What the EndoNet paper does

*Twinanda et al., "EndoNet: A Deep Architecture for Recognition Tasks on Laparoscopic
Videos", IEEE TMI 36(1):86-97, 2017* (<https://arxiv.org/abs/1602.03012>).

EndoNet is an AlexNet-based CNN fine-tuned from ImageNet that solves two tasks at once on
Cholec80 (80 laparoscopic cholecystectomy videos, 25 fps, annotated at 1 fps):

1. **phase recognition** — 7 classes (Preparation, CalotTriangleDissection, ClippingCutting,
   GallbladderDissection, GallbladderRetraction, CleaningCoagulation, GallbladderPackaging);
2. **instrument presence detection** — 7 binary labels (grasper, bipolar, hook, scissors,
   clipper, irrigator, specimen bag).

The architecture shares a convolutional trunk and splits into two fully connected task
branches; multi-task training improves both tasks. For *phase recognition* over time the
paper then trains an SVM on the EndoNet features and feeds the SVM posteriors into a
Hierarchical Hidden Markov Model (HHMM) that models phase transitions. Evaluation uses
frame accuracy plus phase-level precision/recall averaged per video, together with the
confusion matrix.

## What is implemented here

Two model definitions live in `ml/models/`:

| File | Contents | Status |
| --- | --- | --- |
| `endonet.py` | Faithful AlexNet-based EndoNet: conv1-5 trunk, fc6/fc7, `concat(fc6, fc7)` feeding `fc_phase(7)` and `fc_tool(7)` | Implemented, **not trained** (needs the 75 GB Cholec80 video release or a GPU budget) |
| `phase_net.py` | `PhaseNet`: ResNet-18 ImageNet trunk + `phase_head(7)` + `tool_head(7)` — the **shipped** model | Trained, checkpoint in `ml/checkpoints/phase_net.pt` |

The multi-task idea (shared visual trunk, phase head, instrument head) and the temporal
stage (transition modelling on top of frame posteriors) follow the paper. The differences are
explicit and intentional:

* backbone: ResNet-18 instead of AlexNet;
* the trunk is **frozen** during fitting (ImageNet weights) and only the task heads are
  trained with multinomial logistic regression on the 512-d pooled features;
* the temporal stage is a first-order HMM (Viterbi) instead of HHMM, plus a moving average;
* training data is a CholecT50 frame subset, not the full Cholec80 video set.

**This is not EndoNet and is never described as EndoNet in the UI or API.** The API reports
`name: phase_net_seg8k`, `backbone: resnet18`, and the dataset string.

## Data and splits

Source: CholecT50 (1 fps frames derived from Cholec80 videos) + CAMMA `ch80_labels.zip`
annotations. Details and licensing in `docs/DATASET.md`.

* 3,192 frames sampled from 30 videos (≈110 frames/video, evenly spaced).
* **Video-level split**: 20 train videos / 5 validation / 5 test. Frames of a video never
  appear in two splits, so reported metrics are not inflated by frame leakage.
* Split definition is written to `ml/data/dataset_split.json` at manifest build time.

## Training procedure

```bash
python -m ml.training.train_phase_net \
  --manifest ml/data/manifest_cholect50.csv \
  --frames-root data/cholect50_frames \
  --output ml/checkpoints/phase_net.pt
```

1. Extract frozen ResNet-18 features per frame (cached per video in `--cache-dir`, so the run
   resumes after an interruption).
2. Fit `LogisticRegression(class_weight="balanced")` for the phase head and one binary
   logistic regression per instrument.
3. Copy the fitted weights into `PhaseNet` heads and save a self-contained checkpoint
   (`state_dict` + metadata, 42.7 MB) so serving needs no internet access.
4. Write `ml/checkpoints/metrics.json` with the measured metrics and the estimated transition
   matrix.

## Measured results (test videos, 522 frames)

| Configuration | Accuracy | Macro F1 | Adjacent (±1) |
| --- | --- | --- | --- |
| Frame-level (argmax) | 0.550 | 0.423 | 0.701 |
| + short-segment filter | 0.640 | — | — |
| + temporal decoding per video | **0.805** | **0.602** | **0.902** |

Per-phase F1 (frame level): P1 0.436, P2 0.639, P3 0.400, P4 0.614, P5 0.095, P6 0.386,
P7 0.389. Confusion matrix and full per-phase precision/recall are in
`ml/checkpoints/metrics.json` and exposed by `GET /api/model/status`.

Validation split (470 frames): frame 0.560 / macro F1 0.401 → temporal 0.740 / 0.563.

Interpretation: the visual trunk already separates the long, visually distinct phases
(Calot dissection, gallbladder dissection); the temporal stage is what makes the workflow
usable, which is the same effect the EndoNet paper reports for its HHMM stage. Packaging (P5)
is under-represented in training (63 frames overall) and is the clear weak point.

## Evaluation utilities

`ml/evaluation/metrics.py` provides accuracy, per-phase precision/recall/F1, macro and
weighted averages, adjacent (near-miss) accuracy and the confusion matrix. `TemporalConfig`
controls smoothing; `ml/training/train_phase_net.py` evaluates both raw and temporally decoded
predictions **per video** so no prediction path crosses a video boundary.

## Reproducing or improving

* Swap `--frames-root` for a full Cholec80 frame dump and the manifest for 80 videos to train
  on the complete dataset.
* Replace the frozen trunk with `torch.optim` fine-tuning (`PhaseNet(pretrained=True)` plus a
  training loop) to approach the paper's numbers; the checkpoint format does not change.
* `EndoNet` can be trained the same way once the 25 fps videos are available — the head names
  and phase ordering already match the product's seven-phase mapping.
