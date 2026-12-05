# ML — models, data and training

```
ml/
├── models/
│   ├── phase_net.py     shipped model: ResNet-18 trunk + phase head + instrument head
│   ├── endonet.py       faithful EndoNet (AlexNet, concat(fc6, fc7)) — defined, not trained
│   └── temporal.py      moving average, transition matrix, Viterbi, short-segment removal
├── datasets/cholec80.py manifest builder for CholecT50 frames and CholecSeg8k
├── training/train_phase_net.py   feature extraction + head fitting + checkpoint export
├── evaluation/metrics.py         accuracy, precision/recall/F1, confusion matrix
├── data/                manifest CSV + split definition (generated)
└── checkpoints/         phase_net.pt (42.7 MB) + metrics.json (measured results)
```

## Train

```bash
python scripts/download_cholec_frames.py --per-video 110 --workers 6   # ~3.2 GB
python -m ml.datasets.cholec80 --source cholect50 \
    --images data/cholect50_frames --records data/cholect50_records.csv \
    --labels data/labels --output ml/data/manifest_cholect50.csv
python -m ml.training.train_phase_net \
    --manifest ml/data/manifest_cholect50.csv \
    --frames-root data/cholect50_frames \
    --output ml/checkpoints/phase_net.pt
```

Requires `PYTHONPATH` to contain the repository root and `backend/` (the canonical phase
definitions live in `backend/app/core/phases.py`).

## Measured results

Test split (5 held-out videos, 522 frames): frame accuracy **0.550** (macro F1 0.423), with
temporal decoding **0.805** (macro F1 0.602). Full numbers, per-phase metrics and the
confusion matrix are in `checkpoints/metrics.json`; the methodology and its limitations are
documented in `docs/ML.md`.

The checkpoint is not a trained EndoNet. EndoNet's pretrained weights are not distributed and
the Cholec80 video release is a 75 GB archive, so the shipped model is a documented,
EndoNet-inspired multi-task network trained on a public Cholec80 frame derivative.
