import { describe, expect, it } from 'vitest';
import { relicSureToBeSold, shopLineState, type ShopRacks } from '../src/ui/Screens';
import type { ShopItem } from '../src/sim/world';

const line = (over: Partial<ShopItem> = {}): ShopItem => ({
  id: 'health',
  name: 'Healing draught',
  detail: 'One red flask.',
  cost: 24,
  sold: false,
  ...over,
});

function racks(over: Partial<ShopRacks> = {}): ShopRacks {
  return {
    shards: 100,
    healthFlasks: 0,
    maxHealthFlasks: 2,
    manaFlasks: 0,
    maxManaFlasks: 2,
    bombs: 0,
    maxBombs: 4,
    traps: 0,
    maxTraps: 3,
    bagSlots: 0,
    maxBagSlots: 20,
    wornSlots: 0,
    maxWornSlots: 5,
    ...over,
  };
}

describe('shop line buttons', () => {
  it('sells a draught when the purse covers it', () => {
    expect(shopLineState(line(), racks())).toEqual({ label: '24 shards', disabled: false });
  });

  it('greys out what the purse cannot cover', () => {
    expect(shopLineState(line(), racks({ shards: 10 }))).toEqual({
      label: '24 shards',
      disabled: true,
    });
  });

  it('says Flasks full instead of offering a draught that cannot be carried', () => {
    expect(shopLineState(line(), racks({ healthFlasks: 2 }))).toEqual({
      label: 'Flasks full',
      disabled: true,
    });
    expect(shopLineState(line(), racks({ healthFlasks: 3 }))).toEqual({
      label: 'Flasks full',
      disabled: true,
    });
  });

  it('blocks the blue draught at a full mana rack too', () => {
    // The stall used to offer the blue draught at 30 shards with the rack full;
    // the sim then refused the sale, so the button did nothing.
    const mana = line({ id: 'mana', name: 'Mana draught', cost: 30, detail: 'One blue flask.' });
    expect(shopLineState(mana, racks({ manaFlasks: 2 }))).toEqual({
      label: 'Flasks full',
      disabled: true,
    });
    expect(shopLineState(mana, racks({ manaFlasks: 0 }))).toEqual({
      label: '30 shards',
      disabled: false,
    });
  });

  it('refuses a two-bomb bundle that only half fits', () => {
    // Three of four bombs: the bundle costs a full 40 shards and the sim used to
    // clamp the fill to one bomb, so the walker paid double for what they got.
    const bombs = line({ id: 'bomb', name: 'Bomb bundle', cost: 40, detail: 'Two bombs.' });
    expect(shopLineState(bombs, racks({ bombs: 3 }))).toEqual({
      label: 'Only 1 fits',
      disabled: true,
    });
    expect(shopLineState(bombs, racks({ bombs: 4 }))).toEqual({
      label: 'Bombs full',
      disabled: true,
    });
    expect(shopLineState(bombs, racks({ bombs: 2 }))).toEqual({
      label: '40 shards',
      disabled: false,
    });
  });

  it('refuses a two-trap bundle that only half fits', () => {
    const traps = line({ id: 'trap', name: 'Trap bundle', cost: 40, detail: 'Two traps.' });
    expect(shopLineState(traps, racks({ traps: 2 }))).toEqual({
      label: 'Only 1 fits',
      disabled: true,
    });
    expect(shopLineState(traps, racks({ traps: 1 }))).toEqual({
      label: '40 shards',
      disabled: false,
    });
  });

  it('only blocks the health line when the red flask rack is full', () => {
    expect(shopLineState(line({ id: 'mana' }), racks({ healthFlasks: 2 }))).toEqual({
      label: '24 shards',
      disabled: false,
    });
  });

  it('keeps a sold line sold even with a full purse and empty racks', () => {
    expect(shopLineState(line({ sold: true }), racks({ shards: 999 }))).toEqual({
      label: 'Sold',
      disabled: true,
    });
  });

  it('refuses a 110-shard relic that is certain to be sold on the spot', () => {
    // Full bag and every worn slot taken: the pickup has nowhere to go but the
    // sell-on-the-spot path, which pays 8-24 shards for a relic that cost 110+.
    const relic = line({ id: 'relic', name: 'Merchant relic', cost: 110, detail: '' });
    const full = racks({ bagSlots: 20, maxBagSlots: 20, wornSlots: 5, maxWornSlots: 5 });
    expect(shopLineState(relic, full)).toEqual({ label: 'Bag full', disabled: true });
    expect(relicSureToBeSold(full)).toBe(true);
  });

  it('refuses the relic line whenever the bag is full, even with an empty worn slot', () => {
    const relic = line({ id: 'relic', name: 'Merchant relic', cost: 110, detail: '' });
    const emptySlot = racks({ shards: 500, bagSlots: 20, maxBagSlots: 20, wornSlots: 4, maxWornSlots: 5 });
    expect(shopLineState(relic, emptySlot)).toEqual({ label: 'Bag full', disabled: true });
    expect(relicSureToBeSold(emptySlot)).toBe(false);
  });

  it('still sells a relic when the bag has room', () => {
    const relic = line({ id: 'relic', name: 'Merchant relic', cost: 110, detail: '' });
    const roomy = racks({ shards: 500, bagSlots: 19, maxBagSlots: 20, wornSlots: 5, maxWornSlots: 5 });
    expect(shopLineState(relic, roomy)).toEqual({ label: '110 shards', disabled: false });
  });
});
