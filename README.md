# Odds Calculator

`odds-calc` is an odds calculator for TypeScript and JavaScript that turns decimal, American or fractional prices into payout, implied probability and bookmaker margin. Given every outcome of a market, it also strips the margin out by five published methods, from simple normalisation to Shin's model, and returns the fair odds.

![Odds calculator: a paper calculator, a probability curve on graph paper and a pencil on a desk](assets/banner.webp)

The package has no runtime dependencies and ships ES modules with type declarations, plus an `odds-calc` command for the terminal and a small demo page. The margin-removal results are tested against the reference values published with the R package `implied`.

18+. Knowing the exact margin on a price does not turn it into a good bet. If gambling stops being fun, [Gambling Therapy](https://www.gamblingtherapy.org/) offers free support.

Updated 10 December 2026.

## Quick start

Node 18 or newer. The package is not on npm yet, so build it from the repository:

```bash
git clone https://github.com/Roadplaslicer/odds-calculator.git
cd odds-calculator
npm install
npm run build
npm test
npx odds-calc +240 --stake 25
```

```
decimal      3.4
american     +240
fractional   12/5
implied      29.41%  (break-even win rate)
stake 25    profit 60.00    total return 85.00
```

Pass every outcome of one market and the command prints the margin and the fair line:

```bash
npx odds-calc 2.05 3.20 3.80 --method all
```

```
outcomes     2.05 / 3.2 / 3.8
implied      48.78% / 31.25% / 26.32%
book sum     106.35%
overround    6.35%
hold         5.97%

fair line without the margin
multiplicative   45.87%  29.39%  24.75%   2.180 / 3.403 / 4.041   +118 / +240 / +304
additive         46.67%  29.13%  24.20%   2.143 / 3.432 / 4.132   +114 / +243 / +313
power            46.67%  29.09%  24.24%   2.143 / 3.438 / 4.126   +114 / +244 / +313
odds-ratio       46.34%  29.19%  24.47%   2.158 / 3.426 / 4.087   +116 / +243 / +309
shin             46.46%  29.20%  24.34%   2.152 / 3.425 / 4.108   +115 / +242 / +311
```

`--json` prints one machine-readable line, `--format` forces a format, `--stake` sets the stake (100 by default). From code:

```ts
import { payout, overround, removeMargin } from "odds-calc";

payout(25, "+240").totalReturn;                        // 85
overround([2.05, 3.2, 3.8]).hold;                      // 0.0596755...
removeMargin([2.05, 3.2, 3.8], "shin").fairOdds[0];    // 2.15245...
```

`demo/index.html` runs the same functions in the browser. It imports `../dist/index.js`, so build first and serve the folder over HTTP (for example `python3 -m http.server`), then open `/demo/`.

## Supported formats

Every function takes a price as a string or a number and converts it to decimal odds first. A string is read by its shape, and an explicit format overrides the guess.

| You pass | Read as | Decimal odds |
|---|---|---|
| `3.4` or `"3.4"` | decimal | 3.4 |
| `"+240"`, `"-125"` | American | 3.4, 1.8 |
| `"12/5"`, `"evens"` | fractional | 3.4, 2 |
| `"240", "american"` | American, by the second argument | 3.4 |
| `"−125"` (Unicode minus) | American | 1.8 |

A bare number with no sign is always decimal, because `150` could be either. Decimal odds of 1 or less, American prices between −100 and +100 and a zero in a fraction all throw `OddsError`.

Going back the other way, `toAmerican` gives +100 for even money and a minus price below it. `toFractional` finds the closest fraction by continued fractions, with the denominator capped at 100 by default, and says whether it is exact. 1.83 becomes 83/100 exactly; with the cap set to 10 it becomes 5/6, flagged as approximate.

```ts
import { convert, toFractional } from "odds-calc";

convert("1.83");
// { decimal: 1.83, american: -120.48..., fractional: { num: 83, den: 100, exact: true },
//   impliedProbability: 0.54644... }
toFractional(1.83, 10);   // { num: 5, den: 6, exact: false }
```

## Payout and implied probability

`payout(stake, odds)` returns the profit, the total return including the stake, and the break-even win rate, which is the implied probability 1 / decimal. Three bets side by side:

| Bet | Decimal | Profit | Total return | Implied probability |
|---|---|---|---|---|
| 25 at +240 | 3.4 | 60.00 | 85.00 | 29.41% |
| 40 at 7/4 | 2.75 | 70.00 | 110.00 | 36.36% |
| 50 at 1.83 | 1.83 | 41.50 | 91.50 | 54.64% |

Two more helpers build on the same conversion. `expectedValue(p, odds)` takes your own probability of the win and returns the expected result per unit staked, `p × (d − 1) − (1 − p)`. At +140 that is +0.08 for p = 0.45 and −0.04 for p = 0.40; it is exactly zero at the implied probability, 41.67%. `parlay(legs)` multiplies the legs of an accumulator: −110, +120 and 1.5 combine to 6.3.

The expected value is only as good as the `p` you pass in. The library has no way to check it.

## Removing the margin

For a whole market, `overround(odds)` adds up the implied probabilities. On 2.05 / 3.20 / 3.80 the book sum is 106.35%, so the overround is 6.35%. The hold, 1 − 1 / book sum = 5.97%, is the share a book keeps when stakes arrive in proportion to the prices.

`removeMargin(odds, method)` takes the margin back out. All five methods give probabilities that sum to exactly 1, and they differ in where they take the margin from. With r the implied probabilities, B their sum and n the number of outcomes:

| Method | Formula | Fitted parameter |
|---|---|---|
| `multiplicative` | p = r / B | B |
| `additive` | p = r − (B − 1) / n | the deduction per outcome |
| `power` | p = r^(1/k) | k, solved so Σp = 1 |
| `odds-ratio` | p = r / (c + r − c·r) | c, the odds ratio (Cheung) |
| `shin` | p = (√(z² + 4(1 − z)·r²/B) − z) / (2(1 − z)) | z, the share of insider money (Shin) |

Multiplicative scales every outcome by the same factor. The other four take relatively more from long shots, which is how the favourite-longshot bias usually shows up in prices. On the 2.05 / 3.20 / 3.80 line above, each of the four prices the favourite shorter than plain normalisation does, between 2.14 and 2.16 instead of 2.18. On a two-way line additive and Shin give the same answer, as the `implied` documentation notes, and the test suite checks it.

Additive can return a negative probability for a heavy outsider. The six-runner example from Clarke, Kovalchik and Ingram (2017), quoted in the `implied` vignette, gives −0.0317 for the last runner; the other methods keep every probability positive. The fitted methods are solved by bisection to machine precision.

### Accuracy against the reference

The formulas follow the [introduction vignette of the R package `implied`](https://cran.r-project.org/web/packages/implied/vignettes/introduction.html) by Jonas C. Lindstrøm, and `test/margin.test.ts` checks the library against the three football lines printed there. Multiplicative and additive match all nine printed probabilities to the last printed digit. For the fitted methods the R code stops its solvers at a tolerance of about 1.2 × 10⁻⁴ ([package source on CRAN](https://cran.r-project.org/package=implied)), so its printed values carry a little solver error:

| Method | Largest difference from the vignette | What the tests also check |
|---|---|---|
| multiplicative, additive | below 6 × 10⁻⁸ (rounding) | Σp = 1 |
| odds-ratio | 1.8 × 10⁻⁷ | c reproduces every bookmaker probability to 10⁻¹² |
| power | 2.4 × 10⁻⁶ | k reproduces every bookmaker probability to 10⁻¹² |
| shin | 1.5 × 10⁻⁵ | z is a fixed point of the Jullien–Salanié iteration to 10⁻¹² |

On the first line, z comes out at 0.010608 here and 0.010547 in the vignette, while both sets of probabilities sum to 1 within 10⁻⁷. The sum barely moves with z near the root, which is why the R iteration stops early.

## API reference

All functions accept `odds` as `string | number` and an optional `format: "decimal" | "american" | "fractional"`.

| Function | Returns |
|---|---|
| `parseOdds(odds, format?)` | decimal odds |
| `detectFormat(text)` | the format a string would be read as |
| `fromAmerican(a)`, `fromFractional(num, den)`, `fromProbability(p)` | decimal odds |
| `toAmerican(decimal)` | American price, unrounded |
| `toFractional(decimal, maxDen = 100)` | `{ num, den, exact }` |
| `impliedProbability(odds, format?)` | 1 / decimal |
| `convert(odds, format?)` | `{ decimal, american, fractional, impliedProbability }` |
| `payout(stake, odds, format?)` | `{ stake, decimal, profit, totalReturn, breakEven }` |
| `expectedValue(p, odds, format?)` | expected result per unit staked |
| `parlay(legs, format?)` | decimal odds of the combined bet |
| `overround(odds[], format?)` | `{ bookSum, overround, hold }` |
| `removeMargin(odds[], method?, format?)` | `{ method, probabilities, fairOdds, parameter }` |

`removeMargin` defaults to `multiplicative`. Errors are `OddsError`, a subclass of `Error`. `npm test` compiles the sources and the 33 tests in `test/` and runs them with the built-in `node:test` runner; the only dev dependencies are `typescript` and `@types/node`.

If you only need a number now, the [odds calculator for payout, implied probability and margin](https://roadplaslicer.github.io/slot-rtp-data/odds-calculator/?utm_source=github&utm_medium=readme&utm_campaign=Roadplaslicer) on Slot RTP data does the single-bet and two- or three-way cases in the browser and walks through each formula in plain words.

## FAQ

### How do you calculate odds payout in code?

Convert the price to decimal odds and multiply by the stake for the total return; subtract the stake for the profit. `payout(25, "+240")` gives a profit of 60 and a total return of 85.

### How do I convert American odds to decimal in JavaScript?

A plus price becomes 1 + A / 100 and a minus price 1 + 100 / |A|. `parseOdds("+240")` returns 3.4 and `parseOdds("-125")` returns 1.8. `toAmerican` goes the other way.

### How do you calculate the bookmaker margin from odds?

Sum 1 / odds over every outcome of the market. The excess over 1 is the overround, 6.35% on 2.05 / 3.20 / 3.80. `overround()` returns it with the hold, 5.97% on the same line.

### Which method should I use to remove the vig?

Multiplicative is the common default and the easiest to explain. When long shots carry more of the margin, power, odds-ratio and Shin usually give fairer prices for the favourite; Štrumbelj compares several of them on real bookmaker odds in the International Journal of Forecasting (2014). Run `--method all` to see how much the choice moves your line.

### Can an odds calculator find value bets?

No. It turns a price into the probability that price needs to break even. A bet has positive expected value only if your own probability is right and higher than that, and no formula here can check your estimate.

## License

MIT, see [LICENSE](LICENSE). The reference probabilities in the tests are quoted from the `implied` vignette with a link to their source.
