import {describe,it,expect} from 'vitest';
import {rawRatioWithRust} from '../../src/services/engine';
describe('Rust/WASM intermediate ratio interface',()=>{it('calculates measured divided by median',async()=>expect(await rawRatioWithRust(60,30)).toBe(2));it('rejects zero median',async()=>await expect(rawRatioWithRust(1,0)).rejects.toThrow());it('rejects non-finite input',async()=>await expect(rawRatioWithRust(Number.NaN,1)).rejects.toThrow());});
