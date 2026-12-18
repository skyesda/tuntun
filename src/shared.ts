export const isDemoLogin = (account: string) => account === '1' || account === '2' || account === '3'

export const sensitive = (text: string) =>
  /(?:\d[\s-]*){7,}|微信|手机号|身份证|支付宝|银行卡|二维码|(?:实付|转账)|[\w.-]+@[\w.-]+/.test(
    text,
  )
export const fields = ['food', 'shop', 'place', 'time', 'points', 'note', 'day'] as const
export type Draft = Record<(typeof fields)[number], string>
export const empty: Draft = {
  food: '',
  shop: '',
  place: '',
  time: '',
  points: '',
  note: '',
  day: '0',
}
