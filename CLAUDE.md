# CLAUDE.md — 楽譜作成アプリ（piano-score-app）

このファイルは Claude Code が毎回読む指示書です。**ここに書いた方針は、個別の指示より優先して守ってください。**
方針を変える必要があると思ったら、実装する前に必ず私（開発者）に提案して確認を取ってください。

## 1. このアプリは何か

- 家族3人（開発者・母・姉）が使う、**ピアノ専用（大譜表）の楽譜作成Webアプリ**。母と姉は保育士で、園で使う曲の楽譜を作る。
- URLをブラウザ（Windows の Chrome が主。Mac の Chrome・Safari、iPhone の Safari でも使う）で開くだけで使える。インストールは不要。
- 仕様の正は `docs/SPEC.md`。**仕様と実装が食い違ったら SPEC.md が正しい。** 仕様を変えるときは、先に SPEC.md の修正案を出す。
- 開発の進め方は「開発手順書」のステップ単位（ステップ0〜11）。**頼まれたステップの範囲だけを実装し、先のステップの機能を先回りして作らない。**

## 2. 絶対に守る制約

1. **費用は0円。** 有料サービス、有料API、課金が発生しうる設定は使わない。
2. **構成は「案A」で固定。**
   - 楽譜の編集・表示・再生・保存・共有・印刷 → **Google Apps Script（GAS）の Web アプリ**
   - マイク録音と採譜（音 → 音符）だけ → **GitHub Pages の録音ページ**（`recorder/`）
   - 理由: GAS の HTML Service は iframe のサンドボックス内で動き、`getUserMedia()`（マイク）が
     「Permissions policy violation」で拒否される。Google 公式トラブルシューティングの回避策
     （別ドメインのページを新しいタブで開き、`window.opener.postMessage` で GAS に結果を返す）に従う。
   - **GAS の画面の中でマイクを使おうとしない。** サーバー（Cloud Run 等）も立てない。
3. **楽譜データは Google ドライブの共有フォルダに保存する。** 外部DB（Firebase など）は使わない。
4. **ログイン情報・秘密情報をコミットしない。** `.clasprc.json`、トークン、個人のメールアドレスは Git に入れない。
   フォルダIDや録音ページURLは「スクリプトプロパティ」に置き、コードに直書きしない。
5. 画面の文言・エラーメッセージ・コメント・ドキュメントは**日本語**。利用者はパソコンに詳しくない前提。
6. **Windows・Mac・iPhone のどれでも動くこと。** iPhone の Safari で動かないライブラリや書き方を使わない。

## 3. フォルダ構成

```
piano-score-app/
  CLAUDE.md            … この指示書
  README.md            … 開発の始め方・デプロイ手順
  docs/
    SPEC.md            … 仕様書（正）
    GUIDE.md           … 家族向け使い方（ステップ11で作成）
  gas/                 … GAS プロジェクト（clasp で push する。rootDir はここ）
    appsscript.json
    Code.js            … doGet とサーバー関数（保存・一覧など）
    Index.html         … 画面の骨組み（include で下記を読み込む）
    *.html             … クライアントJS/CSS は GAS の制約上 .html ファイルに書く（例: js_model.html, css.html）
  recorder/            … 録音ページ（GitHub Pages で公開する静的サイト）
    index.html
    *.js
  tests/               … Node.js で実行できる純粋関数のテスト
  .github/workflows/   … recorder/ を GitHub Pages に公開する Actions
```

- GAS 側は npm のビルドを使わない。外部ライブラリは CDN（cdn.jsdelivr.net）の `<script>` で読み込む。
- テスト可能な純粋関数（データ変換・音高計算・量子化など）は、GAS 用の .html とは別に
  `tests/` から読み込める形（同じロジックを Node.js でも動かせる形）にして、テストを付ける。
  方法は実装時に提案すること（例: ロジックを `gas/lib/*.js` に置き、ビルド不要で両方から使える書き方にする）。

## 4. 技術の決定事項

| 領域 | 採用 | メモ |
|---|---|---|
| 楽譜の表示 | **abcjs**（MIT） | ScoreData → ABC 記法に変換して描画。大譜表、歌詞、コードネーム、1段ごとのSVG出力に対応 |
| 再生・移調試聴 | **abcjs の synth** | ピアノ音色。移調試聴は楽譜データを変えずに再生時だけ移調する |
| 採譜エンジン1 | **Basic Pitch**（Spotify, Apache-2.0, `@spotify/basic-pitch`） | 22050Hz モノラル入力。TensorFlow.js |
| 採譜エンジン2 | **Onsets and Frames**（Google Magenta, `@magenta/music`） | 16kHz 入力。ピアノ独奏向け。TensorFlow.js |
| 単音の予備 | **pitchy**（MIT） | 判定で和音が実用にならない場合のみ |
| PDF | ブラウザの印刷（A4, `@page`）→「PDFに保存」 | 予備案: jsPDF + svg2pdf.js |
| GAS の開発 | **clasp** | `gas/` を push。Apps Script API を有効化済み |
| 録音ページ公開 | **GitHub Pages**（GitHub Actions で `recorder/` を公開） | 公開リポジトリ（無料枠の条件） |

- 2つの採譜エンジンはどちらも TensorFlow.js を含むため、**同時に読み込まない**。選ばれた方だけを動的に読み込む。
  衝突する場合はエンジンごとに別ページに分けてよい。
- 採譜エンジンは共通のインターフェースで包み、出力は必ず下記の `RecordingResult` にそろえる（GAS 側はエンジンを意識しない）。
- 新しいライブラリを追加するときは、ライセンス（無料で使えるか）とメンテナンス状況を確認し、私に提案してから入れる。

## 5. データの決まり

- **楽譜の中身は `ScoreData`（JSON）1つだけが正。** 画面表示・再生・印刷は毎回 ScoreData から作り直す。
  ABC 文字列や SVG を保存したり、表示側の状態を正として扱ったりしない。
- ScoreData の形は `docs/SPEC.md` の「データモデル（ScoreData）」に従う。形を変えるときは `version` を上げ、
  古いデータを読めるように変換処理を書く。

### 録音結果の形式（RecordingResult）

録音ページ → GAS へ `postMessage` で送るデータ。単音モードでも同じ形にする。

```json
{
  "type": "piano-score-app/recording-result",
  "version": 1,
  "engine": "basic-pitch",
  "mode": "chord",
  "settings": { "tempo": 100, "beats": 4, "beatType": 4, "countInBeats": 4 },
  "durationSec": 12.5,
  "notes": [
    { "midi": 60, "startSec": 0.512, "endSec": 1.020, "velocity": 0.8 }
  ]
}
```

- `engine`: `"basic-pitch"` / `"onsets-and-frames"` / `"pitchy"`
- `mode`: `"chord"`（和音）/ `"mono"`（単音）
- `startSec` は**カウントイン終了時点を 0** とする（カウントイン中の音は捨てる）。
- GAS 側の受信処理は `event.origin` が GitHub Pages のオリジンと一致し、かつ `type` が一致する場合だけ受け取る。
- 予備の受け渡し方法として、同じ JSON をファイルで保存 → GAS 画面で読み込む機能を持つ。

## 6. GAS の決まり

- Web アプリのデプロイ設定: **次のユーザーとして実行 = アクセスしているユーザー（USER_ACCESSING）**、
  **アクセスできるユーザー = Google アカウントを持つ全員（ANYONE）**。
  データの読み書き権限は、ドライブの共有フォルダの共有設定で家族に限定する。
- スクリプトプロパティ: `DATA_FOLDER_ID`（共有フォルダのID）、`RECORDER_URL`（録音ページのURL）。
- サーバー関数は `google.script.run` から呼ぶ。失敗時は日本語のメッセージを返し、画面に表示する。
- GAS の制限（1回の実行は6分まで など）を意識し、重い処理（採譜・量子化・描画）はブラウザ側で行う。
- 削除はドライブのゴミ箱への移動にとどめる（完全削除しない）。

## 7. 作業の進め方（毎回）

1. 依頼を受けたら、**まず日本語で計画を出す**（変更するファイル、作る関数、確認方法）。私の承認後に実装する。
2. 実装後は、純粋関数のテストを実行して結果を報告する。
3. 最後に、**私が手で確認する手順**を番号付きで日本語で書く（どのURLを開き、何を押し、何が見えれば成功か）。
4. 私が行う手作業（clasp push、デプロイ、GitHub の設定など）がある場合は、Mac のターミナル前提の具体的なコマンドで示す（開発は Mac で行う）。
5. わからないこと、仕様に書かれていないことは推測で進めず、質問する。
6. コミットは私が確認してから行う。コミットメッセージは日本語でよい。

## 8. やらないこと

- 頼まれていないステップの機能を作る。
- 仕様書にない機能を「ついでに」追加する（提案は歓迎）。
- 構成（案A）や保存先を勝手に変える。
- テストのために本番の共有フォルダのデータを消す・書き換える。
