// GAS 用の .html（script 要素で囲んだ JS）を Node で実行して、中で定義したグローバル変数を取り出す。
import fs from 'node:fs';
import vm from 'node:vm';

/** ファイルの中身（テストでも確かめられるように返す）。 */
export function readGasHtml(name) {
  return fs.readFileSync(new URL(`../../gas/${name}.html`, import.meta.url), 'utf8');
}

/**
 * @param {string} name gas/ の中のファイル名（拡張子なし）
 * @param {string} globalName 取り出す変数名（例: 'ScoreLib'）
 */
export function loadGasLib(name, globalName) {
  const html = readGasHtml(name);
  const code = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const ctx = {};
  vm.runInNewContext(`${code}\nthis.${globalName} = ${globalName};`, ctx);
  return ctx[globalName];
}
