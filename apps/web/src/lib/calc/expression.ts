// La calcolatrice: legge un conto scritto a mano («2x1,29 + 3,50», «50 - 20%») senza
// eval. + − × ÷ (anche x, *, /, :), parentesi, virgola o punto decimale, segno meno
// davanti. Percentuali da cassa: «a + b%» e «a - b%» aggiungono o tolgono il b% di a,
// altrove b% vale b/100 («50 × 20%» = 10).

type Token = number | '+' | '-' | '*' | '/' | '(' | ')' | '%';

const OPERATORS: Record<string, Token> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '*': '*',
  x: '*',
  X: '*',
  '×': '*',
  '/': '/',
  ':': '/',
  '÷': '/',
  '(': '(',
  ')': ')',
  '%': '%',
};

const NUMBER = /^\d+(?:[.,]\d+)?/;

class Invalid extends Error {}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const c = input.charAt(i);
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const number = NUMBER.exec(input.slice(i))?.[0];
    if (number) {
      i += number.length;
      // «1,2,3»: un altro separatore subito dopo non è un numero.
      if (/[.,]/.test(input.charAt(i))) throw new Invalid();
      tokens.push(Number(number.replace(',', '.')));
      continue;
    }
    const op = OPERATORS[c];
    if (!op) throw new Invalid();
    tokens.push(op);
    i++;
  }
  return tokens;
}

/** Un pezzo del conto; `percent` se è solo una percentuale («20%»), per le somme da cassa. */
interface Part {
  value: number;
  percent: boolean;
}

class Parser {
  private at = 0;
  private readonly tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.at];
  }

  private take(): Token | undefined {
    return this.tokens[this.at++];
  }

  done(): boolean {
    return this.at === this.tokens.length;
  }

  sum(): number {
    let total = this.product();
    let value = total.value;
    for (let op = this.peek(); op === '+' || op === '-'; op = this.peek()) {
      this.take();
      const sign = op === '+' ? 1 : -1;
      const right = this.product();
      value += sign * (right.percent ? value * right.value : right.value);
      total = { value, percent: false };
    }
    return total.value;
  }

  private product(): Part {
    let part = this.factor();
    for (let op = this.peek(); op === '*' || op === '/'; op = this.peek()) {
      this.take();
      const right = this.factor();
      part = {
        value: op === '*' ? part.value * right.value : part.value / right.value,
        percent: false,
      };
    }
    return part;
  }

  private factor(): Part {
    const token = this.take();
    if (token === '-') {
      const inner = this.factor();
      return { value: -inner.value, percent: inner.percent };
    }
    if (typeof token === 'number') return this.percentOf(token);
    if (token === '(') {
      const inner = this.sum();
      if (this.take() !== ')') throw new Invalid();
      return this.percentOf(inner);
    }
    throw new Invalid();
  }

  private percentOf(value: number): Part {
    if (this.peek() !== '%') return { value, percent: false };
    this.take();
    return { value: value / 100, percent: true };
  }
}

/** Il risultato del conto, o null se è incompleto, sbagliato o divide per zero. */
export function evaluate(input: string): number | null {
  try {
    const parser = new Parser(tokenize(input));
    const value = parser.sum();
    if (!parser.done() || !Number.isFinite(value)) return null;
    return value === 0 ? 0 : value; // mai «-0»
  } catch (e) {
    if (e instanceof Invalid) return null;
    throw e;
  }
}
