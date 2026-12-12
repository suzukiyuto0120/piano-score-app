/**
 * 楽譜作成アプリ（GAS Web アプリ）のサーバー側コード。
 */

/**
 * Web アプリの URL を開いたときに呼ばれ、画面（Index.html）を返す。
 */
function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('楽譜作成アプリ')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * 別の .html ファイルの中身を読み込む。
 * Index.html の中で <?!= include('css') ?> のように使う（CSS・クライアントJS を分けて置くため）。
 * @param {string} name 拡張子を除いたファイル名
 * @return {string} ファイルの中身
 */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
