const hiragana = {
  "あ": "a",
  "い": "i",
  "う": "u",
  "え": "e",
  "お": "o",
  "か": "ka",
  "き": "ki",
  "く": "ku",
  "け": "ke",
  "こ": "ko",
  "きゃ": "kya",
  "きゅ": "kyu",
  "きょ": "kyo",
  "さ": "sa",
  "し": "shi",
  "す": "su",
  "せ": "se",
  "そ": "so",
  "しゃ": "sha",
  "しゅ": "shu",
  "しょ": "sho",
  "た": "ta",
  "ち": "chi",
  "つ": "tsu",
  "て": "te",
  "と": "to",
  "ちゃ": "cha",
  "ちゅ": "chu",
  "ちょ": "cho",
  "な": "na",
  "に": "ni",
  "ぬ": "nu",
  "ね": "ne",
  "の": "no",
  "にゃ": "nya",
  "にゅ": "nyu",
  "にょ": "nyo",
  "は": "ha",
  "ひ": "hi",
  "ふ": "fu",
  "へ": "he",
  "ほ": "ho",
  "ひゃ": "hya",
  "ひゅ": "hyu",
  "ひょ": "hyo",
  "ま": "ma",
  "み": "mi",
  "む": "mu",
  "め": "me",
  "も": "mo",
  "みゃ": "mya",
  "みゅ": "myu",
  "みょ": "myo",
  "や": "ya",
  "ゆ": "yu",
  "よ": "yo",
  "ら": "ra",
  "り": "ri",
  "る": "ru",
  "れ": "re",
  "ろ": "ro",
  "りゃ": "rya",
  "りゅ": "ryu",
  "りょ": "ryo",
  "わ": "wa",
  "ゐ": "wi",
  "ゑ": "we",
  "を": "wo",
  "ん": "n",
  "が": "ga",
  "ぎ": "gi",
  "ぐ": "gu",
  "げ": "ge",
  "ご": "go",
  "ぎゃ": "gya",
  "ぎゅ": "gyu",
  "ぎょ": "gyo",
  "ざ": "za",
  "じ": "ji",
  "ず": "zu",
  "ぜ": "ze",
  "ぞ": "zo",
  "じゃ": "ja",
  "じゅ": "ju",
  "じょ": "jo",
  "だ": "da",
  "ぢ": "ji, dji, jyi",
  "づ": "dzu, zu",
  "で": "de",
  "ど": "do",
  "ぢゃ": "ja",
  "ぢゅ": "ju",
  "ぢょ": "jo",
  "ば": "ba",
  "び": "bi",
  "ぶ": "bu",
  "べ": "be",
  "ぼ": "bo",
  "びゃ": "bya",
  "びゅ": "byu",
  "びょ": "byo",
  "ぱ": "pa",
  "ぴ": "pi",
  "ぷ": "pu",
  "ぺ": "pe",
  "ぽ": "po",
  "ぴゃ": "pya",
  "ぴゅ": "pyu",
  "ぴょ": "pyo"
};

const symbols = Object.keys(hiragana);
const readings = [...new Set(Object.values(hiragana))];

function shuffle(values) {
  const items = [...values];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function choicesFor(symbol) {
  const answer = hiragana[symbol];
  const choices = [answer];
  // A listed alternative such as "zu" must not be another choice for "dzu, zu".
  const used = new Set(answer.split(", "));
  for (const reading of shuffle(readings)) {
    const variants = reading.split(", ");
    if (variants.some(value => used.has(value))) continue;
    choices.push(reading);
    if (choices.length === 4) break;
    for (const value of variants) used.add(value);
  }
  return shuffle(choices);
}

const question = document.getElementById("show-symbol");
const feedback = document.getElementById("answer-grader");
const cards = [...document.querySelectorAll("#card-container button")];

function nextQuestion() {
  const symbol = symbols[Math.floor(Math.random() * symbols.length)];
  const choices = choicesFor(symbol);
  question.textContent = symbol;
  feedback.textContent = "";
  cards.forEach((card, i) => {
    card.querySelector(".reading").textContent = choices[i];
    card.removeAttribute("data-result");
  });
}

function checkAnswer(card) {
  const choice = card.querySelector(".reading").textContent;
  const correct = choice === hiragana[question.textContent];
  card.dataset.result = correct ? "correct" : "incorrect";
  feedback.textContent = correct ? `“${choice}” is correct!` : `“${choice}” is incorrect.`;
}

for (const card of cards) card.addEventListener("click", () => checkAnswer(card));
document.getElementById("answer-submit").addEventListener("click", nextQuestion);
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (/^[1-4]$/.test(event.key)) {
    checkAnswer(cards[Number(event.key) - 1]);
  } else if (event.key === "ArrowLeft" || event.key === "ArrowRight" ||
             (event.key === "Enter" && event.target.tagName !== "BUTTON")) {
    event.preventDefault();
    nextQuestion();
  }
});
nextQuestion();
