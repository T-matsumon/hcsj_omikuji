/**
 * おみくじ抽選ロジック（ブラウザ非依存・純粋関数）
 *
 * - 得票数（votes）に基づく対数重み付け非復元抽出
 * - レアリティ別枠抽選（合計11人・重複なし・枠不足フォールバック対応）
 * - 総合運（大運）・放置少女運勢（◎ / 〇 / △）抽選
 */

/**
 * キャラの抽選重みを算出する。
 * votes が null / undefined / 非有限数 / 0 以下の場合は baseWeight（デフォルト 1）。
 * votes が正の数値の場合は Math.log10(votes + logOffset) * coefficient。
 */
export function calcCharacterWeight(character, voteWeightConfig = {}) {
  const {
    enabled = true,
    baseWeight = 1,
    logOffset = 10,
    coefficient = 1,
  } = voteWeightConfig;

  const safeBase = Number.isFinite(baseWeight) && baseWeight > 0 ? baseWeight : 1;
  if (!enabled) {
    return safeBase;
  }

  const votes = character?.votes;
  if (typeof votes !== 'number' || !Number.isFinite(votes) || votes <= 0) {
    return safeBase;
  }

  const rawWeight = Math.log10(votes + logOffset) * coefficient;
  if (!Number.isFinite(rawWeight) || rawWeight <= 0) {
    return 0.0001;
  }
  return Math.max(rawWeight, 0.0001);
}

/**
 * 重み付き非復元抽出（重複なし）。
 * items.length < count の場合はエラーにせずある分だけ返す。
 */
export function weightedSampleWithoutReplacement(
  items,
  count,
  getWeight,
  rng = Math.random,
) {
  if (!Array.isArray(items) || items.length === 0 || count <= 0) {
    return [];
  }

  const pool = items.map((item) => {
    const w = Number(getWeight(item));
    return {
      item,
      weight: Number.isFinite(w) && w > 0 ? w : 0,
    };
  });

  const targetCount = Math.min(Math.floor(count), pool.length);
  const selected = [];

  for (let i = 0; i < targetCount; i += 1) {
    const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);

    let chosenIndex = 0;
    if (totalWeight <= 0) {
      // 全要素の重みが0以下になった場合の安全フォールバック（均等抽出）
      chosenIndex = Math.min(Math.floor(rng() * pool.length), pool.length - 1);
    } else {
      let threshold = rng() * totalWeight;
      chosenIndex = pool.length - 1;
      for (let j = 0; j < pool.length; j += 1) {
        threshold -= pool[j].weight;
        if (threshold < 0) {
          chosenIndex = j;
          break;
        }
      }
    }

    const [picked] = pool.splice(chosenIndex, 1);
    selected.push(picked.item);
  }

  return selected;
}

/**
 * raritySlots の順序と人数に従って重複なしで副将を抽選する。
 */
export function drawLineupByRarity(
  characters,
  raritySlots,
  voteWeightConfig,
  rng = Math.random,
) {
  if (!Array.isArray(characters) || !Array.isArray(raritySlots)) {
    return [];
  }

  const usedIds = new Set();
  const lineup = [];

  for (const slot of raritySlots) {
    if (!slot || !slot.rarity || slot.count <= 0) {
      continue;
    }

    const allowedRarities = Array.isArray(slot.rarity)
      ? new Set(slot.rarity)
      : new Set([slot.rarity]);

    // 該当レアリティの候補から、同一 id を除外してユニークな候補プールを作る
    const seenInPool = new Set();
    const candidates = [];
    for (const ch of characters) {
      if (!ch || !allowedRarities.has(ch.rarity) || !ch.id) {
        continue;
      }
      if (usedIds.has(ch.id) || seenInPool.has(ch.id)) {
        continue;
      }
      seenInPool.add(ch.id);
      candidates.push(ch);
    }

    const picked = weightedSampleWithoutReplacement(
      candidates,
      slot.count,
      (ch) => calcCharacterWeight(ch, voteWeightConfig),
      rng,
    );

    for (const ch of picked) {
      usedIds.add(ch.id);
      lineup.push(ch);
    }
  }

  return lineup;
}

/**
 * 総合運（大運）を weight に基づいて1件抽選する。
 */
export function drawOverallFortune(fortunes, rng = Math.random) {
  const activeFortunes = (fortunes || []).filter(
    (f) => f && Number.isFinite(Number(f.weight)) && Number(f.weight) > 0,
  );
  if (activeFortunes.length === 0) {
    throw new Error('有効な総合運（weight > 0）が設定されていません。');
  }

  const [chosen] = weightedSampleWithoutReplacement(
    activeFortunes,
    1,
    (f) => Number(f.weight),
    rng,
  );
  return chosen;
}

/**
 * 放置少女運勢（◎ / 〇 / △）を各項目ごとに抽選する。
 */
export function drawSubFortunes(
  subFortunes,
  fortune,
  subFortuneSymbols,
  rng = Math.random,
) {
  if (!Array.isArray(subFortunes) || !Array.isArray(subFortuneSymbols)) {
    return [];
  }

  const weightsMap = fortune?.symbolWeights || {};

  return subFortunes.map((item) => {
    const [pickedSymbol] = weightedSampleWithoutReplacement(
      subFortuneSymbols,
      1,
      (sym) => {
        const custom = weightsMap[sym.id];
        if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 0) {
          return custom;
        }
        return Number(sym.defaultWeight) || 1;
      },
      rng,
    );

    return {
      ...item,
      symbol: pickedSymbol.symbol,
      symbolId: pickedSymbol.id,
      symbolLabel: pickedSymbol.label,
    };
  });
}

/**
 * おみくじ一式を抽選する。
 */
export function drawOmikuji(characters, settings, rng = Math.random) {
  const fortune = drawOverallFortune(settings.fortunes, rng);
  const subFortunes = drawSubFortunes(
    settings.subFortunes,
    fortune,
    settings.subFortuneSymbols,
    rng,
  );
  const lineup = drawLineupByRarity(
    characters,
    settings.raritySlots,
    settings.voteWeight,
    rng,
  );

  return {
    fortune,
    subFortunes,
    lineup,
    drawnAt: new Date().toISOString(),
  };
}
