# Gauss City 3D

**by Fatema Al Nofouri**

A static, browser-only 3D neon cyberpunk visualization of rings of algebraic integers built with Three.js (ES modules from CDN), plain HTML, CSS, and JavaScript — no backend or build step required.

---

## Live Features

1. **Core City ($\mathbb{Z}[i]$)**: Interactive 3D city of Gaussian integers $a + bi$ with $|a|, |b| \le N$ ($N \in [5, 40]$), `InstancedMesh` rendering, `UnrealBloomPass`, starfield, fog, mobile-ready `OrbitControls`, click/tap algebraic inspector, and English / Arabic (RTL) toggle.
2. **Ring Switcher**: Plug-in ring architecture supporting **Gaussian integers $\mathbb{Z}[i]$**, **Eisenstein integers $\mathbb{Z}[\omega]$** (hexagonal lattice), and **$\mathbb{Z}[\sqrt{-5}]$** (non-UFD ring with pulsing red non-unique factorizations).
3. **Quotient Ring Mode ($\mathbb{Z}[i]/(z)$)**: Animates folding the infinite city into the $N(z)$ canonical classes computed via Hermite Normal Form, and floats the glowing 3D force-directed **zero-divisor graph $\Gamma(\mathbb{Z}[i]/(z))$** overhead.
4. **Gaussian Moat Explorer**: Dedicated 2D first-quadrant prime map up to radius $R = 1000$ with selectable step size $k \in \{\sqrt{2}, 2, \sqrt{8}, \sqrt{10}, \sqrt{18}, \sqrt{20}, \sqrt{26}\}$, powered by a **Web Worker** BFS from $1+i$.
5. **Animated Euclidean Algorithm (GCD)**: Pick any two buildings $\alpha, \beta$ in $\mathbb{Z}[i]$ or $\mathbb{Z}[\omega]$ to watch glowing light beams trace every division step $r_{k-1} = q_k r_k + r_{k+1}$ down to $\gcd(\alpha, \beta)$, alongside the exact Bézout identity $x\alpha + y\beta = \gcd(\alpha, \beta)$.
6. **Photorealistic Architectural Night Skyline (Phase 5.5)**: Procedural beveled skyscrapers, mid-rise setback towers, slender prime glass spires with beacons, and unit civic plazas — all built with merged geometries and `InstancedMesh` per style, procedural lit-window curtain walls (encoding prime type through light, not paint), wet reflective streets, street lamps, `PMREMGenerator + RoomEnvironment` IBL, soft moonlight shadows, Day/Night `Sky` shader toggle, `OutlinePass` selection + smooth camera fly-to, hover tooltips, and Low/Medium/High quality presets.
7. **Critical Strip & Riemann Hypothesis Explorer (Phase 6)**: Interactive 3D glowing terrain of $\log|\zeta_K(\sigma + it)|$ for $\mathbb{Q}(i)$, 2D critical line plot with refined zeros of $\zeta(s)$ and $\beta(s)$, Prime Ideal Race $\pi_K(x)$ vs $\operatorname{Li}(x)$ up to $10^6$, Chebyshev's Bias chart, and a BigInt deterministic **Miller Primality Test** under GRH (Bach's bound).

---

## The Mathematics Behind Gauss City 3D

### 1. Algebraic Integers & Norms

In a quadratic ring of integers $\mathcal{O}_K$, every element $z$ has a multiplicative **field norm** $N(z) = z \bar{z} \in \mathbb{Z}_{\ge 0}$, meaning $N(zw) = N(z)N(w)$.

| Ring | Elements | Norm $N(z)$ | Units ($N(z)=1$) | Lattice Geometry |
| :--- | :--- | :--- | :--- | :--- |
| **Gaussian** $\mathbb{Z}[i]$ | $a + bi$ | $a^2 + b^2$ | $\pm 1, \pm i$ (4 units) | Square grid $(a, b)$ |
| **Eisenstein** $\mathbb{Z}[\omega]$, $\omega = e^{2\pi i/3}$ | $a + b\omega$ | $a^2 - ab + b^2$ | $\pm 1, \pm \omega, \pm \omega^2$ (6 units) | Hexagonal $a(1,0) + b(-\tfrac{1}{2}, \tfrac{\sqrt{3}}{2})$ |
| **$\mathbb{Z}[\sqrt{-5}]$** | $a + b\sqrt{-5}$ | $a^2 + 5b^2$ | $\pm 1$ (2 units) | Rectangular $(a, b\sqrt{5})$ |

Units have $\Omega(z) = 0$ and appear as flat glowing tiles at ground level. Two elements are **associates** if they differ by multiplication by a unit; they generate the same principal ideal $(z)$.

---

### 2. Primes, Irreducibles & Prime Splitting

In a Unique Factorization Domain (UFD) such as $\mathbb{Z}[i]$ or $\mathbb{Z}[\omega]$, **prime** and **irreducible** are identical. Every rational prime $p \in \mathbb{Z}$ exhibits one of three behaviors when lifted into the ring:

- **Ramified (Gold)**: The ideal $(p)$ becomes the square of a prime ideal.
  - In $\mathbb{Z}[i]$: $p = 2 = -i(1+i)^2$.
  - In $\mathbb{Z}[\omega]$: $p = 3 = -\omega^2(1-\omega)^2$.
  - In $\mathbb{Z}[\sqrt{-5}]$: $p = 5 = -(\sqrt{-5})^2$ (principal), while $p = 2$ ramifies into a non-principal prime ideal $\mathfrak{p}_2^2$.
- **Split (Cyan)**: The rational prime factors into two distinct conjugate primes of norm $p$.
  - In $\mathbb{Z}[i]$: $p \equiv 1 \pmod 4$, e.g. $5 = (2+i)(2-i)$.
  - In $\mathbb{Z}[\omega]$: $p \equiv 1 \pmod 3$, e.g. $7 = (3+\omega)(2-\omega)$.
  - In $\mathbb{Z}[\sqrt{-5}]$: $p \equiv 1, 9 \pmod{20}$ splits principally.
- **Inert (Magenta)**: The rational prime remains prime in the larger ring, with norm $p^2$.
  - In $\mathbb{Z}[i]$: $p \equiv 3 \pmod 4$, e.g. $3, 7, 11$.
  - In $\mathbb{Z}[\omega]$: $p \equiv 2 \pmod 3$, e.g. $2, 5, 11$.
  - In $\mathbb{Z}[\sqrt{-5}]$: $p \equiv 11, 13, 17, 19 \pmod{20}$.

Building height equals $\Omega(z)$, the number of prime (or irreducible) factors counted with multiplicity. In $\mathbb{Z}[i]$ this is computed directly from the prime factorization $N(z) = \prod p^k$: $p=2$ contributes $k$, $p \equiv 1 \pmod 4$ contributes $k$, and $p \equiv 3 \pmod 4$ contributes $k/2$ (and analogously mod $3$ in $\mathbb{Z}[\omega]$).

---

### 3. Failure of Unique Factorization in $\mathbb{Z}[\sqrt{-5}]$

$\mathbb{Z}[\sqrt{-5}]$ is the classic example of a Dedekind domain that is **not** a Unique Factorization Domain:

$$6 = 2 \cdot 3 = (1 + \sqrt{-5})(1 - \sqrt{-5})$$
$$9 = 3 \cdot 3 = (2 + \sqrt{-5})(2 - \sqrt{-5})$$

Here $2, 3, 1 \pm \sqrt{-5}, 2 \pm \sqrt{-5}$ are all **irreducible** (none can be factored into non-units), yet **not prime**: for example, $2 \mid (1+\sqrt{-5})(1-\sqrt{-5}) = 6$, while $2$ divides neither factor.

Because the ideal class group of $\mathbb{Z}[\sqrt{-5}]$ has order **class number $h = 2$**, a theorem of Carlitz guarantees that $\mathbb{Z}[\sqrt{-5}]$ is a **half-factorial domain**: every factorization of a given element into irreducibles has the exact same length, so building height remains well-defined. Elements with more than one distinct factorization pulse in red in the **Non-Unique Factorizations** layer.

---

### 4. Dedekind Zeta Function $\zeta_K(s)$

For a number field $K$, the **Dedekind zeta function** generalizes the Riemann zeta function by summing over all nonzero ideals $I \subseteq \mathcal{O}_K$:

$$\zeta_K(s) = \sum_{I \neq (0)} \frac{1}{N(I)^s}, \qquad \operatorname{Re}(s) > 1.$$

In Gauss City, each building's light intensity is proportional to $N(z)^{-s}$. Raising the slider $s$ from $1.01$ to $4.0$ dims high-norm towers and visibly demonstrates the convergence of the series. The live Zeta panel sums $N(I)^{-s}$ over one canonical representative per principal ideal in the visible grid (labeled *"principal ideals only"* in $\mathbb{Z}[\sqrt{-5}]$, where non-principal ideals also exist).

---

### 5. Quotient Rings $\mathbb{Z}[i]/(z)$ & Zero-Divisor Graphs

For any nonzero $z = a + bi \in \mathbb{Z}[i]$, the principal ideal $(z)$ is the 2D lattice generated by $z = (a, b)$ and $iz = (-b, a)$ of covolume $N(z)$. Computing its **Hermite Normal Form** $\begin{pmatrix} h_{11} & h_{12} \\ 0 & h_{22} \end{pmatrix}$ yields $h_{11} h_{22} = N(z)$ canonical coset representatives $\{ u + vi : 0 \le u < h_{11},\; 0 \le v < h_{22} \}$.

- $\mathbb{Z}[i]/(z)$ is a **finite field** $\mathbb{F}_{N(z)}$ if and only if $z$ is a Gaussian prime (e.g. $\mathbb{Z}[i]/(3) \cong \mathbb{F}_9$, 9 elements, 8 units, 0 zero-divisors).
- Otherwise, $\mathbb{Z}[i]/(z)$ contains nonzero **zero-divisors** ($w \neq 0$ with $w v \equiv 0$ for some $v \neq 0$).
- The **zero-divisor graph** $\Gamma(\mathbb{Z}[i]/(z))$ has the nonzero zero-divisors as vertices and an edge between distinct $w, v$ whenever $w v \equiv 0$.
  - For $z = 2$: 4 elements, 1 zero-divisor ($1+i$).
  - For $z = 5 = (2+i)(2-i)$: by the Chinese Remainder Theorem, $\mathbb{Z}[i]/(5) \cong \mathbb{F}_5 \times \mathbb{F}_5$, giving 8 nonzero zero-divisors whose graph is the complete bipartite graph $K_{4,4}$ (16 edges).

---

### 6. The Gaussian Moat Problem

Can a mathematician walk from $1+i$ to infinity stepping exclusively on Gaussian primes with a fixed maximum Euclidean step size $k$?

This is the **Gaussian Moat Problem**, posed by Basil Gordon in 1962, and it remains an **open problem**. It is known that no walk to infinity exists for $k \le \sqrt{26}$ (and computational bounds reach $k = 6$), yet no proof exists for arbitrary $k$. The Gaussian Moat Explorer runs a Web Worker BFS from $1+i$ across all first-quadrant Gaussian primes up to $R = 1000$ and highlights the reachable component and shortest path to the farthest reachable prime.

---

### 7. The Euclidean Algorithm & Bézout's Identity

Both $\mathbb{Z}[i]$ and $\mathbb{Z}[\omega]$ are **Euclidean domains** with respect to the norm $N$: for any $\alpha, \beta$ ($\beta \neq 0$), rounding each coordinate of $\alpha / \beta$ to the nearest integer gives a quotient $q$ with remainder $r = \alpha - q\beta$ satisfying $N(r) < N(\beta)$ (specifically $N(r) \le \tfrac{1}{2}N(\beta)$ in $\mathbb{Z}[i]$ and $N(r) \le \tfrac{3}{4}N(\beta)$ in $\mathbb{Z}[\omega]$).

Iterating until $r = 0$ produces $\gcd(\alpha, \beta)$ (unique up to units), and back-substitution yields **Bézout coefficients** $x, y$ such that:

$$x\alpha + y\beta = \gcd(\alpha, \beta).$$

In $\mathbb{Z}[\sqrt{-5}]$, GCD mode is disabled because the ring is not Euclidean (nor even a Principal Ideal Domain).

---

### 8. Photorealistic Architectural City Design

Every building in Gauss City is generated procedurally in Three.js with zero external 3D model files:

- **Style by $\Omega(z)$**:
  - $\Omega = 0$ (units): glowing ground-level civic plazas and fountains.
  - $\Omega = 1$ (primes / irreducibles): slender beveled glass spires topped with an antenna and glowing rooftop beacon.
  - $\Omega = 2\text{--}3$: mid-rise towers with stepped setbacks, ledges, and vertical architectural fins.
  - $\Omega \ge 4$: multi-tier skyscrapers with 3 narrowing setbacks, rooftop mechanical penthouses, and helipad rings.
- **Light, Not Paint**: Building facades use reflective dark glass curtain-wall materials lit by `RoomEnvironment` IBL; prime types are encoded purely through window light and rooftop beacons (gold for ramified, cyan for split, magenta for inert, warm-white interior office light with a thin accent strip for composites, pulsing crimson for non-unique factorizations in $\mathbb{Z}[\sqrt{-5}]$).
- **Environment & Performance**: Wet reflective asphalt streets with lane markings, sidewalks, and emissive street-lamp sprites; gradient night sky with stars and optional Day mode using Three.js `Sky`; `OutlinePass` highlight, tuned `UnrealBloomPass`, subtle vignette, FXAA, and Low / Medium / High quality presets.

---

### 9. Dedekind Zeta Zeros, the Critical Strip, Prime Ideal Race, Chebyshev's Bias & Miller's Test

For the Gaussian field $K = \mathbb{Q}(i)$, the Dedekind zeta function factors as:

$$\zeta_K(s) = \zeta(s) \cdot \beta(s), \qquad \beta(s) = L(s, \chi_4) = \sum_{k=0}^{\infty} \frac{(-1)^k}{(2k+1)^s}.$$

- **Borwein Acceleration**: Both the Dirichlet eta series $\eta(s) = (1 - 2^{1-s})\zeta(s)$ and the alternating beta series $\beta(s)$ are evaluated in a Web Worker using Borwein's convergence acceleration with an adaptive term count chosen from $|\operatorname{Im}(s)|$, achieving $< 10^{-9}$ accuracy across the critical strip $0 < \operatorname{Re}(s) < 1$, $0 < \operatorname{Im}(s) \le 60$.
- **Critical Line Zeros**: Non-trivial zeros of $\zeta_K(s)$ are the union of zeros of $\zeta(s)$ (first three at $t \approx 14.134725, 21.022040, 25.010858$) and zeros of $\beta(s)$ (first three at $t \approx 6.020949, 10.243770, 12.988098$). Each is refined by golden-section search and marked by a glowing pillar along the critical line $\sigma = \tfrac{1}{2}$.
- **Prime Ideal Theorem & Error Band**: $\pi_K(x)$ counts prime ideals of $\mathbb{Z}[i]$ with norm $\le x$ — counting $(1+i)$ once at norm $2$, two ideals of norm $p$ for each split prime $p \equiv 1 \pmod 4$, and one ideal of norm $p^2$ for each inert prime $p \equiv 3 \pmod 4$. Under the Generalized Riemann Hypothesis (GRH), $|\pi_K(x) - \operatorname{Li}(x)| = O(\sqrt{x}\log x)$.
- **Chebyshev's Bias**: Comparing rational primes $p \equiv 3 \pmod 4$ (inert in $\mathbb{Z}[i]$) against $p \equiv 1 \pmod 4$ (split in $\mathbb{Z}[i]$) reveals that $p \equiv 3 \pmod 4$ persistently leads. This bias is governed by the imaginary parts of the zeros of $\beta(s) = L(s, \chi_4)$ (and the fact that $\beta(\tfrac{1}{2}) \neq 0$).
- **Miller Primality Test under GRH**: Using Bach's bound $B = \min(n - 1, \lfloor 2(\ln n)^2 \rfloor)$, testing every base $2 \le a \le B$ in the strong probable-prime test becomes a **deterministic** primality test assuming GRH (implemented with arbitrary-precision `BigInt` up to ~40 digits).

> **Status Note**: On 20 November 2026 Levent Alpöge announced a proof of the Riemann Hypothesis and the Generalized Riemann Hypothesis, made with Claude and formalized in Lean. The proof is still under independent review. Results labeled "under GRH" in this app become unconditional if the proof is confirmed.

---

## Deploying to GitHub Pages

This project is 100% static HTML, CSS, and ES modules using Three.js directly from CDN — no bundler or backend is required.

1. Copy the contents of `artifacts/gauss-city/` (`index.html`, `style.css`, `favicon.svg`, `README.md`, and the `js/` directory) into the root of your GitHub repository (or a `/docs` folder).
2. Push to GitHub:
   ```bash
   git add .
   git commit -m "Deploy Gauss City 3D"
   git push origin main
   ```
3. In your repository on GitHub, open **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **Deploy from a branch**, select `main` and `/ (root)` (or `/docs`), and click **Save**.
5. Within a minute, your interactive 3D city will be live at `https://<username>.github.io/<repo>/`.
