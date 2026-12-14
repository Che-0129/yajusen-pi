import type { Mood } from './state.ts';

export const phrases: Record<Mood, string[]> = {
  idle: ['特にはやってないんですけど…コーディングは、やってます'],
  thinking: ['んにゃぴ…', 'これもう分かんねえなぁ', 'で、出ますよ', 'ｸｩｰﾝ'],
  tool: ['じゃあ俺が勃たしてやるか！', 'じゃけん夜行きましょうね～', 'ツール！ツール！'],
  waiting: ['どう？ 出そう？', '早く承認してくれよなー頼むよー', '承認して、どうぞ'],
  done: ['お待たせ！', 'いいねぇ〜', 'Foo↑気持ちぃ〜', 'で、出ますよ（成果）'],
  error: ['ファッ!ｳｰﾝ…', 'まずいですよ！', 'おっ大丈夫か大丈夫か？', 'ｱｰｲｷｿ', '頭にきますよ!', 'ダメみたいですね…'],
};

export function quote(mood: Mood) {
  const label = { idle: '待機中', thinking: '推論・応答中', tool: 'ツール実行中', waiting: '入力待ち', done: '作業完了', error: 'エラー' }[mood];
  const choices = phrases[mood];
  return { label, line: choices[Math.floor(Math.random() * choices.length)] ?? '' };
}
