import type { Store, Message } from './engine.ts'
export const activity: Record<Message['type'], string> = {
  publish: '发布了带饭需求',
  invite: '正在询问是否顺路',
  screen: '确认顺路，正在问同学',
  decline: '婉拒了邀请',
  offer: '发来一份接单约定',
  release: '结束了本轮邀请',
  reject: '请求重新匹配',
  agree: '已确认双方约定',
  pickup: '取到餐，出发啦',
  deliver: '已送到约定地点',
  settle: '确认收餐并完成结算',
  review: '完成了互助评价',
  cancel: '已取消互助',
  chat: '正在转达一条消息',
}
export type Pulse = Pick<Message, 'at' | 'type' | 'from' | 'to' | 'seq' | 'taskId'>
export type Snapshot = { me: number; store: Store; feed: Pulse[]; account: string }
// Only structured milestones are shared outside the order room.
export function timeline(data: Store): Pulse[] {
  return data.orders
    .flatMap((o) => o.events)
    .filter((m) => m.type !== 'chat' && m.type !== 'release')
    .sort((a, b) => b.at.localeCompare(a.at) || b.seq - a.seq)
    .slice(0, 60)
    .map(({ at, type, from, to, seq, taskId }) => ({ at, type, from, to, seq, taskId }))
}
