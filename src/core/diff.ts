import type { DiffResult, DiffRow } from './types';

interface RawEdit {
  type: 'equal' | 'added' | 'removed';
  leftLine: number | null;
  rightLine: number | null;
  text: string;
}

/**
 * Pure LCS line diff producing clean side-by-side aligned rows.
 * Trims common prefix and suffix first for fast O(N*M) execution on large Blogger themes.
 */
export function computeLineDiff(original: string, modified: string): DiffResult {
  const leftLines = original.split(/\r\n|\n|\r/);
  const rightLines = modified.split(/\r\n|\n|\r/);

  let start = 0;
  const minLen = Math.min(leftLines.length, rightLines.length);
  while (start < minLen && leftLines[start] === rightLines[start]) {
    start++;
  }

  let leftEnd = leftLines.length - 1;
  let rightEnd = rightLines.length - 1;
  while (leftEnd >= start && rightEnd >= start && leftLines[leftEnd] === rightLines[rightEnd]) {
    leftEnd--;
    rightEnd--;
  }

  const edits: RawEdit[] = [];

  for (let i = 0; i < start; i++) {
    edits.push({ type: 'equal', leftLine: i + 1, rightLine: i + 1, text: leftLines[i] });
  }

  const midLeft = leftLines.slice(start, leftEnd + 1);
  const midRight = rightLines.slice(start, rightEnd + 1);
  const m = midLeft.length;
  const n = midRight.length;

  // Guard against extreme pathological files in browser main thread
  if (m * n > 250_000) {
    for (let i = 0; i < m; i++) {
      edits.push({ type: 'removed', leftLine: start + i + 1, rightLine: null, text: midLeft[i] });
    }
    for (let j = 0; j < n; j++) {
      edits.push({ type: 'added', leftLine: null, rightLine: start + j + 1, text: midRight[j] });
    }
  } else {
    // Classic LCS DP table
    const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midLeft[i] === midRight[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midLeft[i] === midRight[j]) {
        edits.push({
          type: 'equal',
          leftLine: start + i + 1,
          rightLine: start + j + 1,
          text: midLeft[i],
        });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        edits.push({ type: 'removed', leftLine: start + i + 1, rightLine: null, text: midLeft[i] });
        i++;
      } else {
        edits.push({ type: 'added', leftLine: null, rightLine: start + j + 1, text: midRight[j] });
        j++;
      }
    }
    while (i < m) {
      edits.push({ type: 'removed', leftLine: start + i + 1, rightLine: null, text: midLeft[i] });
      i++;
    }
    while (j < n) {
      edits.push({ type: 'added', leftLine: null, rightLine: start + j + 1, text: midRight[j] });
      j++;
    }
  }

  for (let i = leftEnd + 1; i < leftLines.length; i++) {
    const rIdx = rightEnd + 1 + (i - (leftEnd + 1));
    edits.push({ type: 'equal', leftLine: i + 1, rightLine: rIdx + 1, text: leftLines[i] });
  }

  // Pair adjacent removed+added blocks into side-by-side 'modified' rows
  const rows: DiffRow[] = [];
  let added = 0;
  let removed = 0;
  let modifiedCount = 0;
  let unchanged = 0;

  let k = 0;
  while (k < edits.length) {
    if (edits[k].type === 'equal') {
      rows.push({
        type: 'equal',
        leftLineNumber: edits[k].leftLine,
        rightLineNumber: edits[k].rightLine,
        leftContent: edits[k].text,
        rightContent: edits[k].text,
      });
      unchanged++;
      k++;
    } else {
      const removedBatch: RawEdit[] = [];
      const addedBatch: RawEdit[] = [];
      while (k < edits.length && edits[k].type === 'removed') {
        removedBatch.push(edits[k]);
        k++;
      }
      while (k < edits.length && edits[k].type === 'added') {
        addedBatch.push(edits[k]);
        k++;
      }

      const maxBatch = Math.max(removedBatch.length, addedBatch.length);
      for (let b = 0; b < maxBatch; b++) {
        const rem = removedBatch[b];
        const add = addedBatch[b];
        if (rem && add) {
          rows.push({
            type: 'modified',
            leftLineNumber: rem.leftLine,
            rightLineNumber: add.rightLine,
            leftContent: rem.text,
            rightContent: add.text,
          });
          modifiedCount++;
        } else if (rem) {
          rows.push({
            type: 'removed',
            leftLineNumber: rem.leftLine,
            rightLineNumber: null,
            leftContent: rem.text,
            rightContent: '',
          });
          removed++;
        } else if (add) {
          rows.push({
            type: 'added',
            leftLineNumber: null,
            rightLineNumber: add.rightLine,
            leftContent: '',
            rightContent: add.text,
          });
          added++;
        }
      }
    }
  }

  return {
    rows,
    stats: { added, removed, modified: modifiedCount, unchanged },
  };
}
