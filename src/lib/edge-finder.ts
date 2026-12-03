// Edge Finder - automatická detekce nejsilnějších a nejslabších segmentů
// obchodování (RSI 15M/5M, konfluence FVG/BPR/OB/HVN/POC, počet konfluencí,
// session, jejich kombinace) podle Expectancy.
//
// Je to čistě analytická vrstva NAD existujícími TradeDTO poli a metrikami
// z `analytics.ts` (buildGroupStats) - neduplikuje a nepřepočítává risk/RR/PnL
// (ty žijí výhradně v `calculations.ts`), jen už hotová data agreguje po
// segmentech a řadí podle statistické síly.
//
// Bezpečnostní pravidlo: segment s počtem obchodů < minSampleSize se NIKDY
// nesmí objevit v `topEdges`/`worstEdges` (žádné "2 výherní obchody = edge").
// Takové segmenty se v `segments` i tak vrací (kvůli transparentnosti v UI),
// ale s `insufficientData: true`.

import type { TradeDTO, Session } from "@/types/trade";
import { buildGroupStats, type GroupStats } from "@/lib/analytics";
import { RSI_ZONES, rsiZoneLabel } from "@/lib/rsi";
import { confluenceLabel, generateCombinations } from "@/lib/confluences";

/**
 * Primární konfluence, které uživatel reálně taguje na obchodech vedle RSI
 * (viz priorita 3-7 v Edge Finderu). RSI_15M/RSI_5M/RSI_1H z fixního seznamu
 * `CONFLUENCE_DEFS` se zde vynechávají - ty už mají vlastní, mnohem
 * detailnější rozbor (zóny, hodnota, směr) v `getRsi15mSegments`/`getRsiComboSegments`.
 */
const PRIMARY_CONFLUENCE_KEYS = ["FVG", "BPR", "OB", "HVN", "POC"];

export interface EdgeSegment extends GroupStats {
  /** Kategorie segmentu pro grupování v UI, např. "RSI 15M Zóna", "Session". */
  dimension: string;
  /** true pokud trades < minSampleSize - segment se MUSÍ v UI zobrazit jako nespolehlivý a nikdy ne jako "edge". */
  insufficientData: boolean;
}

function toSegment(dimension: string, key: string, group: TradeDTO[], minSampleSize: number): EdgeSegment {
  return { ...buildGroupStats(key, group), dimension, insufficientData: group.length < minSampleSize };
}

// --- Priorita 1: 15M RSI Cross + RSI hodnota/zóna -----------------------

const DIMENSION_RSI_15M_CROSS = "RSI 15M Cross";
const DIMENSION_RSI_15M_DIRECTION = "RSI 15M Směr";
const DIMENSION_RSI_15M_ZONE = "RSI 15M Zóna";

/**
 * Segmenty pro primární RSI potvrzení (15M): zda cross nastal, jeho směr
 * a zóna hodnoty při crossu. Starší obchody bez RSI dat (rsi15mCrossed=false)
 * spadnou do segmentu "15M Cross nenastal" a nezkreslí zone/direction segmenty
 * (ty čtou jen `rsi15mZone`/`rsi15mDirection`, které jsou u nich null).
 */
export function getRsi15mSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  const segments: EdgeSegment[] = [];

  segments.push(
    toSegment(DIMENSION_RSI_15M_CROSS, "15M Cross nastal", trades.filter((t) => t.rsi15mCrossed), minSampleSize),
    toSegment(DIMENSION_RSI_15M_CROSS, "15M Cross nenastal", trades.filter((t) => !t.rsi15mCrossed), minSampleSize)
  );

  segments.push(
    toSegment(
      DIMENSION_RSI_15M_DIRECTION,
      "15M Bullish cross",
      trades.filter((t) => t.rsi15mCrossed && t.rsi15mDirection === "Bullish"),
      minSampleSize
    ),
    toSegment(
      DIMENSION_RSI_15M_DIRECTION,
      "15M Bearish cross",
      trades.filter((t) => t.rsi15mCrossed && t.rsi15mDirection === "Bearish"),
      minSampleSize
    )
  );

  for (const zone of RSI_ZONES) {
    segments.push(
      toSegment(
        DIMENSION_RSI_15M_ZONE,
        `15M zóna ${rsiZoneLabel(zone)}`,
        trades.filter((t) => t.rsi15mZone === zone),
        minSampleSize
      )
    );
  }

  return segments;
}

// --- Priorita 2: 15M + 5M RSI Cross kombinace ---------------------------

const DIMENSION_RSI_COMBO = "RSI Kombinace (15M+5M)";

/**
 * Jak se liší výkonnost podle toho, jestli nastal jen primární (15M) cross,
 * jen sekundární (5M), oba zároveň (typický "silný" setup), nebo žádný.
 * Stejná filozofie kombinace jako v `analytics.ts` -> `getRsiComboStats`,
 * ale zde navíc explicitně i segment "Žádný RSI Cross" pro úplné srovnání.
 */
export function getRsiComboSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  return [
    toSegment(
      DIMENSION_RSI_COMBO,
      "Pouze 15M RSI Cross",
      trades.filter((t) => t.rsi15mCrossed && !t.rsi5mCrossed),
      minSampleSize
    ),
    toSegment(
      DIMENSION_RSI_COMBO,
      "15M + 5M RSI Cross (oba)",
      trades.filter((t) => t.rsi15mCrossed && t.rsi5mCrossed),
      minSampleSize
    ),
    toSegment(
      DIMENSION_RSI_COMBO,
      "Pouze 5M RSI Cross",
      trades.filter((t) => !t.rsi15mCrossed && t.rsi5mCrossed),
      minSampleSize
    ),
    toSegment(
      DIMENSION_RSI_COMBO,
      "Žádný RSI Cross",
      trades.filter((t) => !t.rsi15mCrossed && !t.rsi5mCrossed),
      minSampleSize
    ),
  ];
}

// --- Priorita 3-7: FVG, BPR, OB, HVN, POC (jednotlivé konfluence) -------

const DIMENSION_CONFLUENCE = "Konfluence";

/**
 * Výkonnost obchodů, které obsahují danou konfluenci (FVG/BPR/OB/HVN/POC),
 * v pevně daném pořadí podle priority z požadavku. Obchod může mít i další
 * konfluence navíc - to řeší samostatně kombinace (priorita 10).
 */
export function getConfluenceSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  return PRIMARY_CONFLUENCE_KEYS.map((key) =>
    toSegment(DIMENSION_CONFLUENCE, confluenceLabel(key), trades.filter((t) => t.confluences.includes(key)), minSampleSize)
  );
}

// --- Priorita 8: Počet konfluencí na obchodu ----------------------------

const DIMENSION_CONFLUENCE_COUNT = "Počet konfluencí";

/**
 * Platí hypotéza "víc konfluencí = silnější setup"? Bucketuje obchody podle
 * `confluences.length` (0, 1, 2, 3, 4+) a porovná jejich výkonnost. 4+ je
 * jeden koš, protože vzorek s 5 a více konfluencemi zároveň bývá v praxi
 * extrémně malý a dál by se jen roztříštil pod minSampleSize.
 */
export function getConfluenceCountSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  const buckets = [0, 1, 2, 3];
  const segments = buckets.map((n) =>
    toSegment(DIMENSION_CONFLUENCE_COUNT, `${n} konfluence`, trades.filter((t) => t.confluences.length === n), minSampleSize)
  );
  segments.push(
    toSegment(DIMENSION_CONFLUENCE_COUNT, "4+ konfluence", trades.filter((t) => t.confluences.length >= 4), minSampleSize)
  );
  return segments;
}

// --- Priorita 9: Obchodní session ---------------------------------------

const DIMENSION_SESSION = "Session";
const SESSIONS: Session[] = ["Asia", "London", "New York", "Other"];

/**
 * Výkonnost podle obchodní session. Session je na obchodu vždy vyplněná
 * (povinné pole), takže zde na rozdíl od RSI/konfluencí nehrozí "null" koš.
 */
export function getSessionSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  return SESSIONS.map((session) =>
    toSegment(DIMENSION_SESSION, session, trades.filter((t) => t.session === session), minSampleSize)
  );
}

// --- Priorita 10: Kombinace faktorů --------------------------------------

const DIMENSION_RSI_CONFLUENCE_COMBO = "RSI + Konfluence";
const DIMENSION_CONFLUENCE_COMBO = "Kombinace konfluencí";

/**
 * Nejsilnější reálný setup podle zadání (15M+5M RSI Cross potvrzený oběma
 * timeframy) + každá z primárních konfluencí zvlášť. Odpovídá na otázku
 * "vyplatí se mi čekat na RSI Cross 15M+5M A ZÁROVEŇ konkrétní konfluenci?".
 */
function getRsiConfluenceComboSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  const bothCrossed = trades.filter((t) => t.rsi15mCrossed && t.rsi5mCrossed);
  return PRIMARY_CONFLUENCE_KEYS.map((key) =>
    toSegment(
      DIMENSION_RSI_CONFLUENCE_COMBO,
      `15M+5M RSI Cross + ${confluenceLabel(key)}`,
      bothCrossed.filter((t) => t.confluences.includes(key)),
      minSampleSize
    )
  );
}

/**
 * Výkonnost dvoj- až vícekonfluenčních kombinací mezi FVG/BPR/OB/HVN/POC
 * (bez RSI, to řeší samostatně `getRsiConfluenceComboSegments` výše).
 * Obchod musí obsahovat VŠECHNY klíče dané kombinace, může mít i další
 * konfluence navíc.
 */
function getConfluenceComboSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  const combos = generateCombinations(PRIMARY_CONFLUENCE_KEYS, 2);
  return combos.map((combo) =>
    toSegment(
      DIMENSION_CONFLUENCE_COMBO,
      combo.map(confluenceLabel).join(" + "),
      trades.filter((t) => combo.every((key) => t.confluences.includes(key))),
      minSampleSize
    )
  );
}

export function getCombinationSegments(trades: TradeDTO[], minSampleSize: number): EdgeSegment[] {
  return [...getRsiConfluenceComboSegments(trades, minSampleSize), ...getConfluenceComboSegments(trades, minSampleSize)];
}

// --- Agregace a žebříček -------------------------------------------------

export interface EdgeFinderResult {
  minSampleSize: number;
  /** Všechny segmenty (i ty s nedostatečným vzorkem) - pro transparentní zobrazení v UI. */
  segments: EdgeSegment[];
  /** Počet segmentů s dostatečným vzorkem (trades >= minSampleSize). */
  qualifyingSegments: number;
  /** TOP segmenty podle Expectancy sestupně - NIKDY neobsahují insufficientData segment. */
  topEdges: EdgeSegment[];
  /** Nejhorší segmenty podle Expectancy vzestupně - NIKDY neobsahují insufficientData segment. */
  worstEdges: EdgeSegment[];
}

/**
 * Hlavní vstupní bod Edge Finderu. Sesbírá segmenty ze všech dimenzí (RSI,
 * konfluence, počet konfluencí, session, kombinace - přidávány postupně),
 * odfiltruje statisticky nevýznamné (`insufficientData`) z žebříčku a vrátí
 * TOP/worst `topN` segmentů podle Expectancy ($ na obchod).
 *
 * `topN` segmentů se bere jen pokud je kvalifikujících segmentů dost, aby se
 * stejný segment nikdy neobjevil zároveň v topEdges i worstEdges.
 */
export function getEdgeFinder(trades: TradeDTO[], minSampleSize = 15, topN = 5): EdgeFinderResult {
  const segments: EdgeSegment[] = [
    ...getRsi15mSegments(trades, minSampleSize),
    ...getRsiComboSegments(trades, minSampleSize),
    ...getConfluenceSegments(trades, minSampleSize),
    ...getConfluenceCountSegments(trades, minSampleSize),
    ...getSessionSegments(trades, minSampleSize),
    ...getCombinationSegments(trades, minSampleSize),
  ];

  const qualifying = segments.filter((s) => !s.insufficientData && s.trades > 0);
  const sorted = [...qualifying].sort((a, b) => b.expectancy - a.expectancy);

  const half = Math.min(topN, Math.floor(sorted.length / 2));
  const topEdges = half > 0 ? sorted.slice(0, half) : sorted.slice(0, topN);
  const worstEdges = half > 0 ? sorted.slice(-half).reverse() : [];

  return {
    minSampleSize,
    segments,
    qualifyingSegments: qualifying.length,
    topEdges,
    worstEdges,
  };
}
