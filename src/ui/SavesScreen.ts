/**
 * The Saves screen: one card per save slot with what it holds, and the actions a player needs to
 * keep their progress safe: play it, export it to a file, import a file into it, or delete it.
 * Destructive actions take a second click; an import that would replace progress says so first.
 */
import type { SlotSummary } from '../save/SaveStore';
import { button, h } from './dom';
import { confirmButton } from './Screens';

/** A save file is a few kilobytes; anything near this is not one, so it is refused unread. */
export const MAX_IMPORT_BYTES = 1_000_000;

export function exportFileName(slot: number, date: Date): string {
  // Save dates elsewhere are local; a UTC filename would label a late-evening
  // or early-morning backup with the wrong day.
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
  return `memory-reconstruction-slot${slot}-${day}.json`;
}

export function savedAtText(savedAt: string): string {
  if (!savedAt) return 'Saved before save slots existed';
  const when = new Date(savedAt);
  if (Number.isNaN(when.getTime())) return 'Saved at an unknown time';
  return `Saved ${when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
}

export function slotHeadline(slot: SlotSummary): string {
  if (slot.newerVersion) return 'Written by a newer build — update the game to play this slot';
  // A slot can hold an expedition but no career record, and a career record
  // can exist before the first run. Neither may be described as empty, and
  // the section number is 1-based everywhere else in the game.
  if (slot.empty && !slot.hasRun) return 'Empty slot';
  const noun = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  const career = `${noun(slot.echoes, 'echo', 'echoes')} · ${noun(
    slot.restorations,
    'restoration',
    'restorations'
  )} · ${noun(slot.runs, 'expedition', 'expeditions')}`;
  const section = Math.max(1, slot.bestDepth);
  if (slot.hasRun && slot.empty) return 'Expedition in progress · no career saved in this slot';
  return `${career} · section ${section}${slot.hasRun ? ' · expedition in progress' : ''}`;
}

/** Offers `text` to the player as a file download. */
function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SavesScreenOptions {
  slots: SlotSummary[];
  /** Last result line: what was exported, imported or refused. */
  status: string;
  /** Optional mounted live region, reused so announcements are not lost on re-render. */
  statusNode?: HTMLElement;
  onPlay: (slot: number) => void;
  onExport: (slot: number) => { name: string; text: string } | undefined;
  onImport: (slot: number, text: string) => void;
  onDelete: (slot: number) => void;
  onStatus: (message: string) => void;
  onBack: () => void;
}

function importButton(slot: SlotSummary, opts: SavesScreenOptions): HTMLElement {
  const input = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      opts.onStatus(`${file.name} is too large to be a save file.`);
      return;
    }
    file
      .text()
      .then((text) => opts.onImport(slot.slot, text))
      .catch(() => opts.onStatus(`${file.name} could not be read.`));
  });
  const choose = (): void => input.click();
  const trigger = deleteSlotEnabled(slot)
    ? confirmButton('Import', 'Replace this slot?', choose, 'btn small')
    : button('Import', choose, 'btn small');
  return h('span', {}, trigger, input);
}

/** What the slot's primary action says and whether it is disabled. An active
 * slot is never an action, and an empty active slot must not claim to be
 * playing; the player starts it from the title screen's Set Out instead. */
export function playSlotAction(slot: Pick<SlotSummary, 'active' | 'empty' | 'newerVersion'>): {
  label: string;
  disabled: boolean;
} {
  if (slot.newerVersion) return { label: 'Newer build', disabled: true };
  if (slot.active) {
    return { label: slot.empty ? 'Active slot' : 'Playing', disabled: true };
  }
  return { label: slot.empty ? 'Start here' : 'Play', disabled: false };
}

/**
 * A slot may be deleted whenever it holds anything at all. Gating on the career
 * alone left an orphaned expedition blob (career gone, run key present)
 * undeletable, so its storage could never be freed.
 */
export function deleteSlotEnabled(slot: Pick<SlotSummary, 'empty' | 'hasRun'>): boolean {
  return !slot.empty || slot.hasRun;
}

function slotCard(slot: SlotSummary, opts: SavesScreenOptions): HTMLElement {
  const action = playSlotAction(slot);
  const play = button(action.label, () => opts.onPlay(slot.slot), 'btn small primary');
  play.disabled = action.disabled;
  const exportBtn = button(
    'Export',
    () => {
      const file = opts.onExport(slot.slot);
      if (!file) return;
      download(file.name, file.text);
      opts.onStatus(`Slot ${slot.slot} exported as ${file.name}.`);
    },
    'btn small'
  );
  exportBtn.disabled = (slot.empty && !slot.hasRun) || slot.newerVersion === true;
  const remove = confirmButton(
    'Delete',
    'Delete for good?',
    () => opts.onDelete(slot.slot),
    'btn small'
  );
  if (!deleteSlotEnabled(slot) && remove instanceof HTMLButtonElement) remove.disabled = true;
  return h(
    'div',
    {
      class: `panel save-slot${slot.active ? ' active' : ''}${slot.empty && !slot.hasRun ? ' empty' : ''}`,
    },
    h(
      'div',
      { class: 'save-slot-head' },
      h('span', { class: 'save-slot-name' }, `Slot ${slot.slot}`),
      slot.active ? h('span', { class: 'save-slot-tag' }, 'Active') : null
    ),
    h('div', { class: 'save-slot-line' }, slotHeadline(slot)),
    slot.empty && !slot.hasRun
      ? null
      : h(
          'div',
          { class: 'save-slot-meta' },
          `${slot.fragments} memor${slot.fragments === 1 ? 'y' : 'ies'} · ${slot.hasRun ? 'expedition in progress' : 'no expedition in progress'} · ${savedAtText(slot.savedAt)}`
        ),
    h('div', { class: 'save-slot-actions' }, play, exportBtn, importButton(slot, opts), remove)
  );
}

export function savesScreen(opts: SavesScreenOptions): HTMLElement {
  const statusNode =
    opts.statusNode ??
    h('div', {
      class: 'save-status',
      role: 'status',
      'aria-live': 'polite',
      tabindex: '-1',
    });
  statusNode.textContent = opts.status;
  return h(
    'div',
    { class: 'screen saves-screen' },
    h('div', { class: 'heading' }, 'Saves'),
    h(
      'div',
      { class: 'subtitle' },
      'Progress saves on its own. Export a slot to keep a copy outside this browser.'
    ),
    h('div', { class: 'save-slots' }, ...opts.slots.map((slot) => slotCard(slot, opts))),
    statusNode,
    h('div', { class: 'menu' }, button('Back', opts.onBack))
  );
}
