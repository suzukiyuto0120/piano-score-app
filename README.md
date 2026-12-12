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

前提: Mac、Google Chrome、Node.js（LTS）、Git、Claude Code、clasp（`npm install -g @google/clasp`）。
Apps Script API を https://script.google.com/home/usersettings で有効にしておきます。
コマンドはすべて Mac の「ターミナル」で、リポジトリのフォルダ（`piano-score-app/`）に移動してから打ちます。

1. このリポジトリを clone し、ターミナルでフォルダに移動する
2. `clasp login` で Google アカウントにログインする
3. `claude` で Claude Code を起動し、開発手順書のステップ1のプロンプトを貼る

### GAS プロジェクトを作る（最初の1回だけ）

1. 次のコマンドで、Google ドライブに GAS プロジェクトを作る。
   ```sh
   clasp create --type webapp --title "楽譜作成アプリ" --rootDir gas
   ```
   - リポジトリの直下に `.clasp.json`（自分のスクリプトID）ができる。このファイルは `.gitignore` に入っていて、コミットされない。
   - 形は `.clasp.json.example` と同じ。別のパソコンで作業するときは、これをコピーして自分のスクリプトIDを入れる。
2. `clasp create` が `gas/appsscript.json` を書き換えるので、リポジトリの版に戻す。
   ```sh
   git checkout -- gas/appsscript.json
   ```

### コードを GAS に送る（変更するたび）

1. 次のコマンドで、`gas/` の中身を GAS に送る。
   ```sh
   clasp push
   ```
   「Manifest file has been updated. Do you want to push and overwrite?」と聞かれたら `y` を押す。

### テストデプロイで画面を確かめる

テスト用 URL は、最後に `clasp push` した内容がそのまま表示されます。開けるのは自分（編集できる人）だけです。

> **注意**：Chrome で複数の Google アカウントにログインしていると、正しいアカウントを選んでも
> 「現在、ファイルを開くことができません」と出て開けません（GAS の画面は1番目のアカウントで開かれるため）。
> **シークレットウィンドウ（⌘ + Shift + N）** で開き、GAS を作ったアカウントだけでログインしてください。
> そのアカウント専用の Chrome プロファイルを作っておいても同じように開けます。

1. 次のコマンドで、Apps Script のエディタを Chrome で開く。
   ```sh
   clasp open-script
   ```
2. 右上の「デプロイ」→「デプロイをテスト」を押す。
3. 「ウェブアプリ」の URL（末尾が `/dev`）をコピーし、シークレットウィンドウで開く。
4. 初回だけ「承認が必要です」と出るので、「アクセスを承認」→ 自分のアカウントを選ぶ →「許可」を押す。
   「このアプリは Google で確認されていません」と出たら「詳細」→「楽譜作成アプリ（安全ではないページ）に移動」で進む。
5. 「楽譜作成アプリ（準備中）」と表示されれば成功。

## 録音ページ（GitHub Pages）

`recorder/` は、マイクで録音して採譜するページです。GitHub Actions（`.github/workflows/pages.yml`）が、
main ブランチの `recorder/` だけを GitHub Pages に公開します。

- URL: https://suzukiyuto0120.github.io/piano-score-app/
- 録音した音はブラウザの中だけで処理し、外には送りません（ページのコードは公開されます）。

### 公開の設定（最初の1回だけ）

1. GitHub のリポジトリの「Settings」→「Pages」を開く。
2. 「Build and deployment」の「Source」を「**GitHub Actions**」にする。
   （ターミナルからなら `gh api -X POST repos/suzukiyuto0120/piano-score-app/pages -f build_type=workflow` でも同じ）
3. main に push すると「Actions」タブで「録音ページを GitHub Pages に公開」が動き、終わると上の URL で開ける。
   `recorder/` を変えていないときは、「Actions」タブからこのワークフローを選んで「Run workflow」で公開し直せる。

### 自分のパソコンで確かめる

マイクは `https://` か `localhost` のページでしか使えないので、次のようにして開きます。

1. 次のコマンドで、簡易サーバーを起動する。
   ```sh
   python3 -m http.server 8000 --directory recorder
   ```
2. Chrome で http://localhost:8000/ を開く。
3. 終わったらターミナルで Control + C を押してサーバーを止める。

### 使い方（試作A）

1. 「● 録音開始」を押し、マイクを「許可」する。ピアノを弾き、「■ 停止」を押す。
2. 採譜エンジンを選んで「採譜する」を押す。初回はモデルの読み込みに時間がかかる。
   標準は Onsets and Frames（ステップ2の判定で決定。docs/SPEC.md §4.6）。
3. エンジンを切り替えると、ページを読み込み直して同じ録音が残る。もう一方のエンジンでも「採譜する」を押す。
4. 「結果を見比べる」で、ピアノロール（青＝Basic Pitch、赤＝Onsets and Frames）と音名の表を見比べる。

### 楽譜アプリ（GAS）への受け渡し（試作B）

1. 楽譜アプリの「録音して入力」を押すと、録音ページが新しいタブで開く（URL に `returnOrigin` などが付く）。
2. 録音・採譜したら、「4. 楽譜アプリに送る」の「この結果を楽譜アプリに送る」を押す。
   `window.opener.postMessage` で、いま選んでいるエンジンの結果（RecordingResult）が楽譜アプリに届く。
3. 楽譜アプリのタブに戻ると、受け取った音の表が出ている。
4. 届かないときは「JSON ファイルに保存」→ 楽譜アプリの「JSON ファイルを読み込む」で同じ結果を読み込める。

- 録音ページは、送り先が GAS の画面（`https://…-script.googleusercontent.com`）か開発用の `http://localhost:…` のときだけ送る。
- 楽譜アプリは、送り元が RECORDER_URL のオリジンで、`type` が `piano-score-app/recording-result` のときだけ受け取る。
- 録音ページを直接開いたときは「送る」は押せない（「JSON ファイルに保存」は使える）。

### テスト

採譜結果・録音結果・楽譜データを扱う関数（`recorder/lib/*.js`、`gas/lib_recording.html`、`gas/lib_score.html`、`gas/lib_input.html`、`gas/lib_transpose.html`、`gas/lib_import.html`、`gas/lib_store.html`、`gas/Code.js` の一部）のテストは、次のコマンドで実行します。
`gas/lib_*.html` は script 要素で囲んだ JS です（GAS は script 要素の外の `<` などを書き換えるため、必ず囲む）。
テストでは script 要素の中身を取り出し、Node の `vm` で実行して確かめます。

```sh
node --test tests/*.test.mjs
```

## 印刷・PDF（ステップ10）

- 編集画面の「🖨 印刷用表示」で、新しいタブに印刷専用の画面（`?view=print&id=楽譜ID`）が開く。保存した楽譜を A4 縦・余白 15mm で表示する。
- 「印刷する」→ 送信先「PDF に保存」・用紙サイズ A4・「ヘッダーとフッター」のチェックを外す →「保存」で PDF になる。
- 段の途中でページが切れないよう、段ごとに別の SVG にしている。

## 設定値（スクリプトプロパティ）

設定のしかた：シークレットウィンドウで `clasp open-script` の URL（Apps Script エディタ）を開く →
左の歯車「プロジェクトの設定」→ 下の「スクリプト プロパティ」→「スクリプト プロパティを追加」→ 名前と値を入れて「スクリプト プロパティを保存」。

| 名前 | 内容 | 設定するステップ |
|---|---|---|
| `RECORDER_URL` | 録音ページ（GitHub Pages）の URL。値は `https://suzukiyuto0120.github.io/piano-score-app/` | 3 |
| `DATA_FOLDER_ID` | 楽譜を保存する共有フォルダの ID | 9 |

### 保存先の共有フォルダを用意する（ステップ9・最初の1回だけ）

1. 自分の Google ドライブで「新規」→「新しいフォルダ」→ 名前を「楽譜アプリデータ」にする。
2. フォルダを右クリック →「共有」→ 母・姉の Google アカウントを入れ、権限を「編集者」にして「送信」。
3. フォルダを開き、アドレス欄の `https://drive.google.com/drive/folders/` の**後ろの文字列**をコピーする（これがフォルダ ID）。
4. 上の手順でスクリプトプロパティ `DATA_FOLDER_ID` に貼り付けて保存する。
5. `clasp push` の後、テスト用 URL を開くと、初回は「このアプリは Google で確認されていません」と出る。
   自作のアプリなので「詳細」→「楽譜作成アプリ（安全ではないページ）に移動」→「許可」で進めてよい（家族も最初の1回だけ同じ操作をする）。

- 一覧の「更新した人」を出すため、GAS の **Drive API（高度なサービス）** を使う（`appsscript.json` に記載。無料）。
- 楽譜の削除はドライブのゴミ箱への移動だけ。ゴミ箱に移せるのはファイルを作った人だけ（ドライブの決まり）。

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
