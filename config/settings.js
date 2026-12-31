/**
 * 2027 放置少女おみくじ 設定ファイル
 *
 * 実データや公開先URL、レアリティ配分、運勢項目などを変更する場合は
 * 原則このファイルと data/characters.json の編集だけで反映できます。
 *
 * 注意: 単体テスト（Node.js）からも読み込まれるため、
 *       このファイル内では window や document を直接参照しないでください。
 */

export const settings = {
  // === 基本情報 ===
  year: 2027,
  appTitle: '2027 放置少女おみくじ',
  appSubtitle: '今年あなたを導く開運副将を占う',
  dataPath: './data/characters.json',

  // === 公開URL・Xシェア設定 ===
  // 空文字 '' の場合は実行時に現在のページURL（window.location.href）を使用します。
  // 公開先が確定したら 'https://example.com/' のように固定URLを設定してください。
  appUrl: '',
  hashtag: '#放置占い2027',
  tweetHeaderPrefix: '【2027放置少女おみくじ】',
  // 引用ポストする元ポストURL（空文字 '' の場合は引用なし）
  quoteTweetUrl: 'https://x.com/matsumon_houchi/status/2138651650936193372',

  // === 演出時間（ミリ秒） ===
  animationDurationMs: 1300,

  // === 総合運（大運） ===
  // weight が 0 以下の運勢は抽選対象外になります。
  // 「張角大吉」を外したい場合は weight: 0 にするか要素を削除してください。
  fortunes: [
    {
      id: 'chokaku_daikichi',
      label: '張角大吉',
      tweetLabel: '★激レア1%★張角大吉',
      badge: '★ 激レア 1%・天下大吉 ★',
      quote: '「だ〜か〜ら！これはだ、大吉じゃ！」',
      sealText: '大吉',
      weight: 1,
      message: '奇跡の引きと神運が舞い込む一年。',
      theme: 'special',
      symbolWeights: { doubleCircle: 100, circle: 0, triangle: 0 },
      artwork: {
        name: '［お正月］張角',
        rarity: 'UR閃',
        url: 'https://game8.jp/houchishoujo/251369',
        image:
          'https://wsrv.nl/?url=https%3A%2F%2Fhouti-wiki.com%2Findex.php%3Fplugin%3Dref%26page%3D%25E5%2589%25AF%25E5%25B0%2586%25E7%2594%25BB%25E5%2583%258F%25E4%25BF%259D%25E7%25AE%25A1%25E5%25BA%25AB%26src%3D%25E5%2589%25AF%25E5%25B0%2586%25E3%2582%25A2%25E3%2583%258F%25E3%2582%2599%25E3%2582%25BF%25E3%2583%25BCUR%E3%83%BB%25E9%2596%258318%25E3%2581%258A%25E6%25AD%25A3%25E6%259C%2588%25E5%25BC%25B5%25E8%25A7%2592.jpg&w=420&output=png',
        fallbackImage:
          'https://img.game8.jp/8445069/24fbee3c964631daa0efa0ec454e09e3.png/show',
        crop: { sx: 0.26, sy: 0.22, sw: 0.48, sh: 0.24 },
      },
    },
    {
      id: 'daikichi',
      label: '大吉',
      weight: 22,
      message: '願い返しもガチャも絶好調。推しを迎える好機到来。',
      theme: 'high',
      symbolWeights: { doubleCircle: 58, circle: 34, triangle: 8 },
    },
    {
      id: 'chukichi',
      label: '中吉',
      weight: 29,
      message: '地道な育成が大きな実りに。仲間の絆が勝利を呼ぶ。',
      theme: 'mid',
      symbolWeights: { doubleCircle: 38, circle: 46, triangle: 16 },
    },
    {
      id: 'shokichi',
      label: '小吉',
      weight: 20,
      message: '焦らず好機を待てば吉。堅実な元宝管理が運を開く。',
      theme: 'mid',
      symbolWeights: { doubleCircle: 26, circle: 50, triangle: 24 },
    },
    {
      id: 'kichi',
      label: '吉',
      weight: 15,
      message: '穏やかな追い風あり。日々の積み重ねを大切に。',
      theme: 'mid',
      symbolWeights: { doubleCircle: 22, circle: 50, triangle: 28 },
    },
    {
      id: 'suekichi',
      label: '末吉',
      weight: 9,
      message: '後半にかけて運気上昇。主力副将の磨き上げに吉。',
      theme: 'low',
      symbolWeights: { doubleCircle: 12, circle: 46, triangle: 42 },
    },
    {
      id: 'kyo',
      label: '凶',
      weight: 4,
      message: '深追い禁物。今日は元宝を温存し、次なる祭りに備えよ。',
      theme: 'kyo',
      symbolWeights: { doubleCircle: 6, circle: 34, triangle: 60 },
    },
  ],

  // === 放置少女運勢項目（カード内グリッド・Xポストに反映） ===
  // 項目名や数を変更するとUI・Xシェア文の両方に自動反映されます。
  subFortunes: [
    { id: 'negaigaeshi', label: '願い返し運', shortLabel: '願い返し' },
    { id: 'domei', label: '同盟運', shortLabel: '同盟' },
    { id: 'gacha', label: 'ガチャ運', shortLabel: 'ガチャ' },
    { id: 'ikusei', label: '育成運', shortLabel: '育成' },
  ],

  // === 放置少女運勢の記号定義 ===
  subFortuneSymbols: [
    { id: 'doubleCircle', symbol: '◎', label: '絶好調', defaultWeight: 35 },
    { id: 'circle', symbol: '〇', label: '好調', defaultWeight: 45 },
    { id: 'triangle', symbol: '△', label: '慎重に', defaultWeight: 20 },
  ],

  // === レアリティ別の排出枠（表示順・合計11人・重複なし） ===
  // rarity には単一文字列（例 'R'）のほか、['SR', 'R'] のような複数レアリティ共有枠も指定できます。
  // キャラデータ側の該当人数が count より少ない場合は、エラーにせずある分だけ抽選します。
  raritySlots: [
    { rarity: 'EX', count: 1 },
    { rarity: 'MR', count: 4 },
    { rarity: 'UR閃', count: 2 },
    { rarity: 'UR', count: 2 },
    { rarity: 'SSR', count: 1 },
    { rarity: ['SR', 'R'], count: 1 },
  ],

  // === レアリティ表示メタ情報 ===
  rarityMeta: {
    EX: { display: 'EX', title: 'EX副将' },
    MR: { display: 'MR', title: 'MR副将' },
    UR閃: { display: 'UR閃', title: 'UR閃副将' },
    UR: { display: 'UR', title: 'UR副将' },
    SSR: { display: 'SSR', title: 'SSR副将' },
    SR: { display: 'SR', title: 'SR副将' },
    R: { display: 'R', title: 'R副将' },
  },

  // === 得票数（votes）の対数重み付け設定 ===
  // - votes が null / undefined / 0 以下の場合: 重み = baseWeight（デフォルト 1）
  // - votes が正の数値の場合: 重み = Math.log10(votes + logOffset) * coefficient
  //   デフォルト設定では Math.log10(votes + 10) となります。
  voteWeight: {
    enabled: true,
    baseWeight: 1,
    logOffset: 10,
    coefficient: 1,
  },

  // === X（旧Twitter）文字数制御（X仕様準拠） ===
  share: {
    maxWeight: 280,
    urlWeight: 23,
    lineupPrefix: '開運副将：',
    separator: '・',
    ellipsisPrefix: '…ほか',
    ellipsisSuffix: '名 続きはリンクで',
  },

  // === 画像保存ファイル名プレフィックス & CORS対応プロキシ ===
  exportImage: {
    filePrefix: 'hcsj_omikuji_2027',
    backgroundColor: '#1B1214',
    corsImageProxy: 'https://wsrv.nl/?url={url}&w=120&h=120&fit=cover&output=png',
    corsImageProxies: [
      'https://wsrv.nl/?url={url}&w=120&h=120&fit=cover&output=png',
      'https://images.weserv.nl/?url={url}&w=120&h=120&fit=cover&output=png',
    ],
    imageTimeoutMs: 8000,
  },
};
