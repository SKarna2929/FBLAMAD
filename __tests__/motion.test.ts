import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Guards against the "works in the browser, closes the app on a phone" class of bug.
 *
 * Code inside `useAnimatedStyle`, `useAnimatedProps`, `useDerivedValue` and gesture callbacks runs
 * on the phone's UI thread, where only worklets may be called. Calling an ordinary helper there
 * (for example `smooth()` from theme/motion) is harmless on the web and fatal on a device.
 * This test reads the source and fails if a UI-thread block calls a motion helper that is not
 * plain data.
 */

const SRC = join(__dirname, '..', 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Text of every block passed to a UI-thread hook or gesture callback in a file. */
function uiThreadBlocks(code: string): string[] {
  const starts = /(useAnimatedStyle|useAnimatedProps|useDerivedValue|useAnimatedReaction|useAnimatedScrollHandler|\.onBegin|\.onStart|\.onUpdate|\.onChange|\.onEnd|\.onFinalize)\(/g;
  const blocks: string[] = [];
  for (let m = starts.exec(code); m; m = starts.exec(code)) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < code.length && depth > 0) {
      if (code[i] === '(') depth++;
      else if (code[i] === ')') depth--;
      i++;
    }
    blocks.push(code.slice(m.index, i));
  }
  return blocks;
}

/** Helpers from theme/motion that are functions and so must not be called on the UI thread. */
const JS_ONLY_HELPERS = ['smooth', 'riseIn', 'slideIn', 'settleIn', 'sinkOut', 'sheetIn'];

describe('animation threading', () => {
  const files = sourceFiles(SRC);

  test('the scan actually finds UI-thread code', () => {
    const total = files.reduce((n, f) => n + uiThreadBlocks(readFileSync(f, 'utf8')).length, 0);
    expect(total).toBeGreaterThan(10);
  });

  test('no UI-thread block calls a motion helper function', () => {
    const offenders: string[] = [];
    for (const file of files) {
      for (const block of uiThreadBlocks(readFileSync(file, 'utf8'))) {
        for (const helper of JS_ONLY_HELPERS) {
          if (block.split(/[^A-Za-z0-9_$]/).includes(helper) && block.includes(`${helper}(`)) offenders.push(`${file.replace(SRC, 'src')}: ${helper}() inside ${block.slice(0, 40).replace(/\s+/g, ' ')}…`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  test('the motion file marks its UI-thread functions as worklets', () => {
    const motion = readFileSync(join(SRC, 'theme', 'motion.ts'), 'utf8');
    // `smooth` and every entering/exiting function body must start with the worklet directive.
    expect(motion).toMatch(/export function smooth\([^)]*\) \{\n\s+'worklet';/);
    const factories = motion.match(/return \(_values: (Entry|Exit)AnimationsValues\): LayoutAnimation => \{\n\s+'worklet';/g) ?? [];
    expect(factories).toHaveLength(5);
  });

  test('no springs or bounces anywhere', () => {
    const banned = /withSpring|\.springify\(|\bZoomIn\b|\bBounceIn|Easing\.(bounce|elastic|back)/;
    const offenders = files.filter((f) => banned.test(readFileSync(f, 'utf8'))).map((f) => f.replace(SRC, 'src'));
    expect(offenders).toEqual([]);
  });
});
