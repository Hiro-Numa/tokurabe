# KURASIST

同じ量あたりの値段の比較、お買い物メモ、レシートから作る家計簿、買った商品の値段の記録をまとめた、暮らしのアプリ。手入力か写真で入れる。
写真の読み取りは端末の中だけで行い、どこにも送らない。

文字の読み取りには PP-OCRv5 mobile（PaddleOCR、Apache-2.0）と ONNX Runtime Web（MIT）を使っている。動かない端末では Tesseract.js（Apache-2.0）を使う。`vendor/LICENSE.md` を参照。
