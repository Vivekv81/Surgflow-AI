# Dataset

## Cholec80 (official)

* 80 laparoscopic cholecystectomy videos, 13 surgeons, 25 fps, phase + tool annotations.
* Published by CAMMA (University of Strasbourg): <https://camma.unistra.fr/datasets/>
* License: **CC-BY-NC-SA 4.0** — academic/non-commercial use, attribution, share-alike.
* The full release (`cholec80.zip`) is **74.9 GB** and is published as a public object:
  <https://s3.unistra.fr/camma_public/datasets/cholec80/cholec80.zip>
  (older documentation references a request form; the object itself is publicly readable).
* Structure inside the archive:

```
cholec80/
├── video01.mp4 … video80.mp4          # 25 fps, ~30-60 min each
├── phase_annotations/video01-phase.txt # frame index (25 fps) + phase name, tab separated
└── tool_annotations/video01-tool.txt   # 1 fps, 7 binary instrument columns
```

Downloading 75 GB is impractical for a small CPU-only environment, so this project trains on
a smaller public derivative (below) while keeping the loader architecture independent of the
source.

## Official label bundle (used for supervision)

CAMMA publishes per-video phase and tool annotations for several splits:

<https://s3.unistra.fr/camma_public/github/selfsupsurg/ch80_labels.zip> (82 MB)

It contains `labels/{train,val,test}/*.pickle`; every entry is a dict with
`unique_id`, `Original_frame_id`, `Frame_id`, `Phase_gt` (0-6) and `Tool_gt` (7 binary
values). `ml/datasets/cholec80.py` normalises the variants of this format (some files omit
`Original_frame_id`, in which case the frame id is recovered from `unique_id % 1e8`).

**Phase index order in the annotations** (as published):

```
0 Preparation · 1 CalotTriangleDissection · 2 ClippingCutting · 3 GallbladderDissection
4 GallbladderRetraction · 5 CleaningCoagulation · 6 GallbladderPackaging
```

The product uses a different display order (packaging is P5, retraction is P7); the mapping is
explicit in `backend/app/core/phases.py::CHOLEC80_INDEX_TO_PHASE_ID`.

## CholecT50 frames (what the shipped checkpoint was trained on)

CholecT50 republishes 50 cholecystectomy videos as **1 fps frames**, which is exactly the rate
of the phase annotations. A public mirror is available as a HuggingFace dataset
(`Voxel51/cholect50`, ~45 GB of PNGs) with an index that maps
`filepath → video_id + frame_number`.

`scripts/download_cholec_frames.py` streams that index, samples `--per-video` frames evenly
across each video and downloads them in parallel:

```bash
python scripts/download_cholec_frames.py \
    --output-dir data/cholect50_frames \
    --records data/cholect50_records.csv \
    --per-video 110 --workers 6
```

Result used for the shipped model: **5,392 frames, 3.2 GB**, of which 3,192 belong to the 30
annotated videos that make up the split. Frame numbers in the records are multiplied by 25 so
they line up with the 25 fps annotation ids.

## Building the training manifest

```bash
python -m ml.datasets.cholec80 \
    --source cholect50 \
    --images data/cholect50_frames \
    --records data/cholect50_records.csv \
    --labels data/labels \
    --output ml/data/manifest_cholect50.csv
```

`--source seg8k` is also supported: CholecSeg8k provides 8,080 frames from 17 Cholec80 videos
with 25 fps frame ids in the file name (`frame_28662_endo.png`). Because those clips cluster
in a few phases, the CholecT50 source is preferred.

The manifest is a CSV with `video_id, frame_id, split, relative_path, phase_index, phase_id,
cholec80_phase_index, tool_*`. Splits are assigned per video (20/5/5) and written to
`ml/data/dataset_split.json`.

## Validation performed

* Every sampled frame resolves to an annotation within the same video.
* All seven phases are present (`P1 183, P2 1327, P3 292, P4 930, P5 63, P6 246, P7 151`
  frames) — the class imbalance is real and handled with `class_weight="balanced"`.
* Video ids of the test split (`video47…video51`) never appear in training.

## Reproducing the shipped checkpoint

```bash
python scripts/download_cholec_frames.py --per-video 110 --workers 6
python -m ml.datasets.cholec80 --source cholect50 \
  --images data/cholect50_frames --records data/cholect50_records.csv \
  --labels data/labels --output ml/data/manifest_cholect50.csv
python -m ml.training.train_phase_net \
  --manifest ml/data/manifest_cholect50.csv \
  --frames-root data/cholect50_frames \
  --output ml/checkpoints/phase_net.pt
```

Training is deterministic (fixed split order, `lbfgs` logistic regression); a re-run on the
same frames reproduces the metrics in `ml/checkpoints/metrics.json` to the last digit.

## Attribution

If you use this project or its outputs, cite the dataset and the paper:

> A. P. Twinanda, S. Shehata, D. Mutter, J. Marescaux, M. de Mathelin, N. Padoy,
> *EndoNet: A Deep Architecture for Recognition Tasks on Laparoscopic Videos*,
> IEEE Transactions on Medical Imaging 36(1):86-97, 2017.

> Cholec80 / CholecT50, CAMMA, University of Strasbourg — CC-BY-NC-SA 4.0.
