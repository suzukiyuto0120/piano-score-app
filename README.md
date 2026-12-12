# 楽譜作成アプリ（piano-score-app）

家族で使う、ピアノ専用（大譜表）の楽譜作成 Web アプリです。
URL をブラウザで開くだけで、楽譜の作成・再生・移調の試聴・A4 印刷ができ、家族で楽譜を共有できます。

## できること

- 大譜表（ト音記号／ヘ音記号を段ごとに選択）に、クリックで音符・休符・和音を入力
- ピアノを弾いて録音し、自動で音符に変換（和音対応を目標。だめなら単音）→ 画面で手直し
- 歌詞（音符の下）とコードネーム（C, G7 など）の入力
- 拍子・調号・テンポの設定
- ピアノの音で再生、速さの調整、移調した音の試聴と楽譜への反映
- A4 の PDF 保存・印刷
- Google ドライブの共有フォルダで家族3人が同じ楽譜を使う

## 仕組み

| 部分 | 置き場所 | 内容 |
|---|---|---|
| 楽譜エディタ | Google Apps Script の Web アプリ（`gas/`） | 編集・再生・保存・共有・印刷 |
| 録音ページ | GitHub Pages（`recorder/`） | マイク録音と採譜（Basic Pitch / Onsets and Frames） |
| データ | Google ドライブの共有フォルダ | 1曲 = 1つの JSON ファイル |

GAS の画面ではマイクが使えないため、録音ページだけを GitHub Pages に置き、新しいタブで開いて結果を GAS に送り返します。
費用はかかりません（GAS・Google ドライブ・GitHub Pages の無料枠のみ）。

## 文書

- [CLAUDE.md](CLAUDE.md) … 開発方針（Claude Code が毎回読む指示書）
- [docs/SPEC.md](docs/SPEC.md) … 仕様書（仕様の正）
- docs/GUIDE.md … 家族向けの使い方（ステップ11で作成）

## 開発の始め方

前提: Windows、Google Chrome、Node.js（LTS）、Git for Windows、Claude Code、clasp（`npm install -g @google/clasp`）。
Apps Script API を https://script.google.com/home/usersettings で有効にしておきます。

1. このリポジトリを clone し、PowerShell でフォルダに移動する
2. `clasp login` で Google アカウントにログインする
3. `claude` で Claude Code を起動し、開発手順書のステップ1のプロンプトを貼る

（GAS の作成・push・デプロイの詳しい手順は、ステップ1で Claude Code がここに追記します）

## 設定値（スクリプトプロパティ）

| 名前 | 内容 | 設定するステップ |
|---|---|---|
| `RECORDER_URL` | 録音ページ（GitHub Pages）の URL | 3 |
| `DATA_FOLDER_ID` | 楽譜を保存する共有フォルダの ID | 9 |

## 開発の進め方

- 開発手順書のステップ0〜11を順に行います。1ステップ = Claude Code の1会話です。
- Claude Code は計画を出してから実装します。計画を確認して承認してください。
- 各ステップの最後に自分で動作確認をしてからコミットします。
- 仕様を変えるときは、先に `docs/SPEC.md` を直します。

## 注意

- `.clasprc.json`（clasp のログイン情報）はコミットしないでください。
- このリポジトリは GitHub Pages の無料利用のため公開です。楽譜データはドライブに保存されるので公開されません。

## 使用ライブラリ

| ライブラリ | 用途 | ライセンス |
|---|---|---|
| abcjs | 楽譜表示・再生 | MIT |
| Basic Pitch（Spotify） | 採譜 | Apache-2.0 |
| Magenta.js / Onsets and Frames（Google） | 採譜 | Apache-2.0 |
| pitchy | 単音の音高検出（予備） | MIT |
