/**
 * 楽譜作成アプリ（GAS Web アプリ）のサーバー側コード。
 */

/**
 * Web アプリの URL を開いたときに呼ばれ、画面を返す。
 * ?view=print&id=楽譜ID のときは印刷専用の画面（Print.html）、それ以外は編集の画面（Index.html）。
 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.view === 'print') {
    var t = HtmlService.createTemplateFromFile('Print');
    t.scoreId = String(p.id || ''); // テンプレートでは <?= ?> で書き出す（自動でエスケープされる）
    return t.evaluate()
      .setTitle(printTitle_(t.scoreId)) // PDF に保存するときのファイル名になる
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('楽譜作成アプリ')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 印刷画面のタブの名前（曲名）。読めなければ決まった名前。 */
function printTitle_(id) {
  try {
    return titleFromFileName(scoreFile_(dataFolder_(), id).getName());
  } catch (e) {
    return '印刷用表示｜楽譜作成アプリ';
  }
}

/** この Web アプリの URL（印刷用表示を新しいタブで開くため）。 */
function getAppUrl() {
  return ScriptApp.getService().getUrl();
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

/**
 * 録音ページ（GitHub Pages）の URL を返す。画面の「録音して入力」から呼ばれる。
 * URL はスクリプトプロパティ RECORDER_URL に置く（コードに直書きしない）。
 * @return {string}
 */
function getRecorderUrl() {
  var url = PropertiesService.getScriptProperties().getProperty('RECORDER_URL');
  if (!url) {
    throw new Error('録音ページの URL（スクリプトプロパティ RECORDER_URL）が設定されていません。');
  }
  return url;
}

// ================= 楽譜の保存・一覧（ステップ9） =================
// 楽譜は共有フォルダ（スクリプトプロパティ DATA_FOLDER_ID）に、1曲 = 「曲名.score.json」（中身は ScoreData）で置く。
// どの関数も {ok:true, ...} か {ok:false, message:'日本語の理由'} を返す（画面にそのまま出せるように）。

var SCORE_SUFFIX = '.score.json';
var NO_ACCESS_MESSAGE = 'このフォルダへのアクセス権がありません。管理者に共有を依頼してください。';

/** 曲名からファイル名を作る（ファイル名に使いにくい記号は全角にする。空なら「無題」）。 */
function scoreFileName(title) {
  var map = { '/': '／', '\\': '＼', ':': '：', '*': '＊', '?': '？', '"': '”', '<': '＜', '>': '＞', '|': '｜' };
  var t = String(title == null ? '' : title).replace(/[\u0000-\u001f]/g, ' ').trim();
  t = t.replace(/[\/\\:*?"<>|]/g, function (c) { return map[c]; });
  return (t || '無題') + SCORE_SUFFIX;
}

/** ファイル名から曲名を取り出す（一覧の表示用）。 */
function titleFromFileName(name) {
  var n = String(name);
  return n.slice(-SCORE_SUFFIX.length) === SCORE_SUFFIX ? n.slice(0, -SCORE_SUFFIX.length) : n;
}

/**
 * 上書きしてよいか。読み込んだ後に他の人が保存していたら（updatedAt が違えば）false。
 * force のとき（利用者が「上書き」を選んだとき）は true。
 */
function canOverwrite(currentUpdatedAt, baseUpdatedAt, force) {
  if (force) return true;
  return (currentUpdatedAt || null) === (baseUpdatedAt || null);
}

/** 日本時間の ISO 形式（ミリ秒まで）。 */
function nowIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Tokyo', "yyyy-MM-dd'T'HH:mm:ss.SSSXXX");
}

function fail_(message) {
  return { ok: false, message: message };
}

/** 共有フォルダ。使えなければ理由つきの例外（message は日本語）。 */
function dataFolder_() {
  var id = PropertiesService.getScriptProperties().getProperty('DATA_FOLDER_ID');
  if (!id) throw new Error('保存先のフォルダ（スクリプトプロパティ DATA_FOLDER_ID）が設定されていません。開発者に連絡してください。');
  try {
    var folder = DriveApp.getFolderById(id);
    folder.getName();
    return folder;
  } catch (e) {
    throw new Error(NO_ACCESS_MESSAGE);
  }
}

/** 共有フォルダの中の楽譜ファイル。見つからなければ例外。 */
function scoreFile_(folder, id) {
  var file;
  try {
    file = DriveApp.getFileById(id);
  } catch (e) {
    throw new Error('楽譜が見つかりませんでした。ほかの人が削除したかもしれません。一覧を読み込み直してください。');
  }
  if (file.isTrashed()) throw new Error('この楽譜はゴミ箱に移されています。一覧を読み込み直してください。');
  var parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === folder.getId()) return file;
  }
  throw new Error('この楽譜は共有フォルダの中にありません。');
}

function readScore_(file) {
  var data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
  data.id = file.getId();
  return data;
}

/** ファイルを最後に更新した人の名前（分からなければ空）。 */
function lastEditorName_(id) {
  try {
    var f = Drive.Files.get(id, { fields: 'lastModifyingUser(displayName,emailAddress)', supportsAllDrives: true });
    var u = f.lastModifyingUser || {};
    return u.displayName || u.emailAddress || '';
  } catch (e) {
    return '';
  }
}

function run_(fn) {
  try {
    return fn();
  } catch (e) {
    var msg = e && e.message ? String(e.message) : String(e);
    // 日本語の理由（こちらで投げたもの）はそのまま、それ以外は分かりやすく包む
    if (!/[ぁ-んァ-ヶ一-龠]/.test(msg)) {
      console.error(msg); // 英語のエラー文は画面に出さず、ログにだけ残す
      msg = 'ドライブとのやりとりに失敗しました。少し待ってからもう一度試してください。';
    }
    return fail_(msg);
  }
}

/** 一覧：曲名・最終更新日時・最終更新者（新しい順）。 */
function listScores() {
  return run_(function () {
    var folder = dataFolder_();
    var items = [];
    var pageToken = null;
    do {
      var res = Drive.Files.list({
        // name contains は語の頭しか調べないので、末尾（.score.json）の確かめはこの後で行う
        q: "'" + folder.getId() + "' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'",
        fields: 'nextPageToken, files(id, name, modifiedTime, lastModifyingUser(displayName, emailAddress))',
        orderBy: 'modifiedTime desc',
        pageSize: 200,
        pageToken: pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true
      });
      (res.files || []).forEach(function (f) {
        if (f.name.slice(-SCORE_SUFFIX.length) !== SCORE_SUFFIX) return;
        var u = f.lastModifyingUser || {};
        items.push({ id: f.id, title: titleFromFileName(f.name), updatedAt: f.modifiedTime, updatedBy: u.displayName || u.emailAddress || '' });
      });
      pageToken = res.nextPageToken;
    } while (pageToken);
    return { ok: true, items: items };
  });
}

/** 楽譜を読み込む。 */
function loadScore(id) {
  return run_(function () {
    var file = scoreFile_(dataFolder_(), id);
    try {
      return { ok: true, score: readScore_(file) };
    } catch (e) {
      throw new Error('楽譜のファイルが壊れていて読めませんでした。');
    }
  });
}

/**
 * 楽譜を保存する。id が null なら新しいファイル、あれば上書き。
 * 上書きの前に、読み込んだ後に他の人が保存していないかを updatedAt で確かめる（force なら確かめない）。
 * @return {{ok:true, score:object}|{ok:false, conflict:true, updatedAt:string, updatedBy:string}|{ok:false, message:string}}
 */
function saveScore(score, baseUpdatedAt, force) {
  return run_(function () {
    if (!score || typeof score !== 'object' || !score.settings || !score.measures) throw new Error('保存する楽譜の形が正しくありません。');
    var folder = dataFolder_();
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) throw new Error('ほかの人が保存している最中です。少し待ってからもう一度保存してください。');
    try {
      var data = JSON.parse(JSON.stringify(score));
      var now = nowIso_();
      var file = null;
      if (data.id) {
        file = scoreFile_(folder, data.id);
        var current = {};
        try { current = readScore_(file); } catch (e) { current = {}; }
        if (!canOverwrite(current.updatedAt, baseUpdatedAt, force)) {
          return { ok: false, conflict: true, updatedAt: current.updatedAt || '', updatedBy: lastEditorName_(file.getId()) || current.updatedBy || '' };
        }
        data.createdAt = current.createdAt || data.createdAt || now;
      } else {
        data.createdAt = now;
      }
      data.updatedAt = now;
      data.updatedBy = Session.getActiveUser().getEmail() || null;
      var name = scoreFileName(data.title);
      if (file) {
        data.id = file.getId();
        file.setContent(JSON.stringify(data));
        if (file.getName() !== name) file.setName(name);
      } else {
        data.id = null;
        file = folder.createFile(name, JSON.stringify(data), 'application/json');
        data.id = file.getId();
        file.setContent(JSON.stringify(data));
      }
      return { ok: true, score: data };
    } finally {
      lock.releaseLock();
    }
  });
}

/** 楽譜を複製する（「曲名 のコピー」）。 */
function duplicateScore(id) {
  return run_(function () {
    var folder = dataFolder_();
    var src;
    try { src = readScore_(scoreFile_(folder, id)); } catch (e) {
      if (/[ぁ-ん]/.test(e.message)) throw e;
      throw new Error('楽譜のファイルが壊れていて複製できませんでした。');
    }
    var now = nowIso_();
    src.title = String(src.title || '無題') + ' のコピー';
    src.createdAt = now;
    src.updatedAt = now;
    src.updatedBy = Session.getActiveUser().getEmail() || null;
    src.id = null;
    var file = folder.createFile(scoreFileName(src.title), JSON.stringify(src), 'application/json');
    src.id = file.getId();
    file.setContent(JSON.stringify(src));
    return { ok: true, id: src.id, title: src.title };
  });
}

/** 楽譜をドライブのゴミ箱へ移す（完全には消さない）。ゴミ箱に入れられるのはファイルを作った人だけ。 */
function trashScore(id) {
  return run_(function () {
    var file = scoreFile_(dataFolder_(), id);
    try {
      file.setTrashed(true);
    } catch (e) {
      var owner = '';
      try { owner = file.getOwner().getName() || file.getOwner().getEmail(); } catch (e2) { owner = ''; }
      throw new Error('この楽譜は作った人' + (owner ? '（' + owner + 'さん）' : '') + 'しか削除できません。');
    }
    return { ok: true };
  });
}
