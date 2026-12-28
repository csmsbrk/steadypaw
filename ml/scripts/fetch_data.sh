#!/usr/bin/env bash
# Downloads the inputs into data/ (ignored by git). Needs KAGGLE_API_TOKEN and an accepted competition entry.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p data/petfinder data/upworthy data/minilm
api=https://api.kaggle.com/v1

# Kaggle answers with a signed link. Fetch it as a plain GET: extra headers break the signature.
kaggle_get() { # endpoint json output
  local link
  link=$(curl -sS --fail-with-body -o /dev/null -w '%{redirect_url}' \
    -H "Authorization: Bearer ${KAGGLE_API_TOKEN:?set KAGGLE_API_TOKEN}" \
    -H 'Content-Type: application/json' -d "$2" "$api/$1")
  [ -n "$link" ] || { echo "Kaggle refused $1. Have you joined the competition?" >&2; exit 1; }
  curl -sS --fail -o "$3" "$link"
}

[ -f data/petfinder/all.zip ] || kaggle_get competitions.CompetitionApiService/DownloadDataFiles \
  '{"competitionName":"petfinder-ai-fur-good"}' data/petfinder/all.zip
[ -f data/upworthy/upworthy.zip ] || kaggle_get datasets.DatasetApiService/DownloadDataset \
  '{"ownerSlug":"barkadiusz","datasetSlug":"upworthy-research-archive"}' data/upworthy/upworthy.zip

# Pinned revision, so the browser and the notebook use the same bytes.
rev=751bff37182d3f1213fa05d7196b954e230abad9
hf=https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/$rev
[ -f data/minilm/model_quantized.onnx ] || curl -sSL --fail -o data/minilm/model_quantized.onnx "$hf/onnx/model_quantized.onnx"
[ -f data/minilm/tokenizer.json ] || curl -sSL --fail -o data/minilm/tokenizer.json "$hf/tokenizer.json"
echo "Data ready in data/"
