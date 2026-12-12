# 楽譜作成アプリ（piano-score-app）

家族で使う、ピアノ専用（大譜表）の楽譜作成 Web アプリです。
URL をブラウザで開くだけで、楽譜の作成・再生・移調の試聴・A4 印刷ができ、家族で楽譜を共有できます。

## できること

- 大譜表（ト音記号／ヘ音記号を段ごとに選択）に、クリックで音符・休符・和音を入力
- ピアノを弾いて録音し、自動で音符に変換（和音対応）→ 画面で手直し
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
- [docs/GUIDE.md](docs/GUIDE.md) … 家族向けの使い方
- [docs/CHECKLIST.md](docs/CHECKLIST.md) … 仕様と実装の照らし合わせ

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
5. 楽譜の一覧画面（「＋ 新しい楽譜」のボタン）が出れば成功。

## 本番公開（家族に送る URL）

テスト用 URL（末尾 `/dev`）は、最後に `clasp push` した内容がすぐ出るので、開発者だけが使う。
家族には、**本番用デプロイ**の URL（末尾 `/exec`）を送る。本番は「デプロイしたときの版」に固定され、`clasp push` しても変わらない。
スクリプトプロパティ（`RECORDER_URL`・`DATA_FOLDER_ID`）はテスト用と本番で共通。

### 最初の1回

1. `clasp push` で最新を送る。
2. 本番用デプロイを作る。
   ```sh
   clasp create-deployment -d "初版"
   ```
   「Deployed AKfycb… @1」のように、デプロイ ID（`AKfycb…`）と版の番号が出る。
3. 本番の URL は `https://script.google.com/macros/s/<デプロイID>/exec`。
   `clasp open-web-app <デプロイID>` で開ける。シークレットウィンドウで開いて、一覧画面が出ることを確かめる。
4. この URL を家族に送る（あわせて [docs/GUIDE.md](docs/GUIDE.md) の「はじめて開くとき」を伝える）。
   デプロイ ID はリポジトリに書かない（`clasp list-deployments` でいつでも確かめられる）。

### 直したものを本番に出す

1. テスト用 URL で確かめてから、`clasp push` する。
2. 同じ URL のまま新しい版にする（`@HEAD` でない方のデプロイ ID を使う）。
   ```sh
   clasp list-deployments
   clasp update-deployment <デプロイID> -d "ステップ◯の修正"
   ```
3. 家族のブラウザで読み込み直すと、新しい版になる。URL は変わらないので送り直さなくてよい。

- 本番の設定は `gas/appsscript.json` のとおり（次のユーザーとして実行＝アクセスしているユーザー、アクセスできるユーザー＝Google アカウントを持つ全員）。
  楽譜を読み書きできるのは、共有フォルダを共有した人だけ。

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

### 使い方

1. 楽譜作成アプリの編集画面で「🎤 録音して入力」を押すと、録音ページが新しいタブで開く（URL に楽譜のテンポ・拍子と `returnOrigin` が付く）。
2. 「マイクを使う」→「● 録音開始」→ 1小節のカウントの後に弾く →「■ 停止」→「採譜する」。
   採譜エンジンの標準は Onsets and Frames（docs/SPEC.md §4.6）。切り替えるとページを読み込み直し、録音は残る。
3. 「この結果を楽譜作成アプリに送る」で、`window.opener.postMessage` により RecordingResult が楽譜作成アプリに届き、確認の欄が開く。
4. 届かないときは「結果をファイルに保存」→ 楽譜作成アプリの「録音結果のファイルを読み込む」で同じ結果を読み込める。

- 録音ページは、送り先が GAS の画面（`https://…-script.googleusercontent.com`）か開発用の `http://localhost:…` のときだけ送る。
- 楽譜作成アプリは、送り元が RECORDER_URL のオリジンで、`type` が `piano-score-app/recording-result` のときだけ受け取る。
- 録音ページを直接開いたときは「送る」は押せない（「結果をファイルに保存」は使える）。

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
