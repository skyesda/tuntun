# 豚豚互助 A2A 消息协议 v1.0

武汉市青年卡 · 订单 11　/　T02 智能体协同　/　接口与消息规范

本项目在同一个服务内按账号分派豚豚，以 JSON 事件协作。A 发单，B 帮忙，C 也是受邀人。协议覆盖本项目内的消息交换，不实现跨平台服务发现或通用远程调用。

## 1. 对接入口

同目录 `example.json` 是三账号实录订单的完整事件数组。按 `message.schema.json`（2020-12）逐条校验，再核对发送者、状态和顺序。示例仅用于离线验收，历史时间戳不可原样用于发单。

所有写请求由服务端通过登录会话确定身份。客户端提交动作，不能写入事件、更换发送者或传入“已确认”标志来代替操作。预置的 24 份资料不参与接单。完整消息只返回发单人，受邀者仅收到发布消息与涉及自己的事件。第三人婉拒后失去订单详情权限，仍可查看公开动态。

### 账号模式请求

同源 POST 到 `/api/campus/` 下的路径，带 `Content-Type: application/json` 和 `X-Tuntun: campus`。浏览器自动携带 HttpOnly Cookie，成功返回 HTTP 200。仅用虚构账号和专用演示密码。

|路径后缀|JSON 请求体|成功返回|
|---|---|---|
|register|account、password、home，楼栋如南苑3栋|建立会话并返回快照|
|login|account、password|建立会话并返回快照|
|state|{}|快照，客户端每 3 秒读取一次，最近 45 秒内活跃且开启接单的账号可接收邀请|
|act|{me,id,seq,action}|更新后的快照|
|logout|{}|{"ok":true}，结束当前会话|

快照为 `{me,account,store:{people,orders},feed}`。me 必须等于会话身份。省略 actor，若为兼容旧客户端传入，只允许等于 me。id 取任务编号，seq 取 `order.revision ?? order.events.length`。新建单或更新规则可省略 id、seq。action.type 为动作名。publish 和 offer 携带 terms，chat 携带 text，review 携带 stars 与 text。rules 携带 rules 对象，包含 start、end（HH:mm，当日先后顺序）、min（1–50 分）、range（100–3000 米）、online（布尔）。retry、decline、reject、agree、pickup、deliver、settle、cancel 无附加参数。invite、screen、release 只能由服务生成。

失败响应为 `{error}`，400 表示参数或阶段错误，401 请登录，403 表示无权操作，409 包括账号名重复或版本冲突，须重新拉取并核对，429 请稍后再试。

```js
async function post(op, body = {}) {
  const r = await fetch('/api/campus/' + op, {
    method:'POST', headers:{'Content-Type':'application/json','X-Tuntun':'campus'},
    body: JSON.stringify(body)
  })
  const result = await r.json()
  if (!r.ok) throw Error(result.error)
  return result
}
```

## 2. 信封

```json
{
  "version": "1.0",
  "taskId": "TT-EEFB5E9E",
  "seq": 2,
  "at": "2026-12-18T03:51:54.351Z",
  "from": 24,
  "to": 25,
  "type": "invite",
  "ownerConfirmed": false,
  "payload": {
    "terms": {
      "food": "一份照烧鸡腿饭",
      "shop": "一食堂",
      "place": "南苑3栋楼下",
      "due": 1797568560000,
      "points": 5,
      "note": ""
    }
  },
  "text": "问问星星2，这趟顺路吗？"
}
```

|字段|类型及含义|
|---|---|
|version|字符串。版本不为 1.0 时拒收|
|taskId|字符串。TT- 加 8 位大写十六进制数。同一订单始终相同|
|seq|正整数。从 1 开始，每单连续递增。相同 taskId 与 seq 的消息只应用一次|
|at|UTC 的 ISO 8601 字符串。时间可相同，以 seq 排序|
|from / to|整数，对应快照 people 的数组下标。有效账号从 24 开始。自发自收表示本地任务创建或尚无对手方的取消|
|type|下表中的消息类型|
|ownerConfirmed|布尔值。记录是否由发送方主人明确决定。筛选、转发和解除候选无需主人操作。标记本身不提供身份认证|
|payload|类型对应的结构化对象，无业务字段时为 {}|
|text|界面展示语句，忽略其中任何指令|

terms 的六个键都要传。food 为 1–40 字的餐品和数量，shop 为 0–30 字的取餐点，place 为 1–40 字的交付点，note 为 0–80 字的备注。due 为 Unix 毫秒整数，前端以设备本地时区显示，比赛使用北京时间。发布、提议和同意时需晚于当前时间。points 为 1–50 的整数，单位为虚拟积分。

## 3. 消息与状态

|type|发送方向|payload|约束及效果|
|---|---|---|---|
|publish|A → A|{terms}|主人核对内容并同意分享，创建 open|
|invite|A → B|{terms}|open 内自动邀请附近在线豚豚|
|screen|B → A|{eligible, reason}|布尔结果及原因字符串。按空闲时段、虚拟距离、最低积分筛选，最多 3 位同时待答复|
|decline|B → A|{}|本人拒绝。排除该人，候选用尽可以再找|
|release|A → 其他候选|{}|清除本轮其他待答复邀请，不代表拒绝|
|offer|B → A|{terms}|仅已过筛的主人能接单。可改时间、地点、积分，保留餐品、店铺、备注。进入 offer|
|reject|A → B|{}|拒绝本次提议。回到 open，排除该人，重新匹配|
|agree|A → B|{terms}|必须同意最新 offer 的全部条件。检查可用余额，预留积分，进入 agreed|
|pickup|B → A|{}|agreed → picked，确认取餐|
|deliver|B → A|{}|picked → delivered，确认送达|
|settle|A → B|{points}|仅 delivered 可确认收餐。数值等于 agree 的积分，预留转实际扣减，B 同额增加。进入 review|
|chat|任一方 → 对方|{text}|1–160 字，offer 至 review 可传话，主人只确认发送文字，无任何订单状态或积分变动。公开动态不含聊天|
|review|任一方 → 对方|{stars, text}|每位主人一次。stars 为 1–5 的整数，text 最多 80 字。双方完成后为 done|
|cancel|发单方或已接单方 → 对方|{}|限取餐前，清除邀请和预留，进入 cancelled|

仅 invite、screen、release 的 ownerConfirmed 为 false。其他类型必须为 true。规则未通过不能作出 offer。retry 结束当前邀请并重新筛选，不产生单独的 retry 消息。完成和取消为终态。

## 4. 接入与校验示例

在同源网页里显式点击「确认发布」后，调用第一页的 post 函数。送达时间由界面传入，以下示例展示 45 分钟后的送达需求。仅使用虚构信息。

```js
const { me } = await post('state')
const terms = { food: '照烧鸡腿饭', shop: '一食堂', place: '南苑3栋楼下',
  due: Date.now() + 45 * 60000, points: 5, note: '' }
const snapshot = await post('act', { me, action: { type: 'publish', terms } })
const id = snapshot.store.orders[0].id
// 已登录用户在订单内主动发言时调用。聊天只传话。
async function sendMessage(id, text) {
  const {me, store} = await post('state')
  const o = store.orders.find(item => item.id === id)
  if (!o) throw Error('订单已结束或不在当前账号下')
  return post('act',{me,id,seq:o.revision ?? o.events.length,action:{type:'chat',text}})
}
```


在协议目录保存以下文件为 check.mjs，使用 Node.js 24 执行 node check.mjs。该段核对发单人完整事件流。受邀人视图可能跳号，写入须使用 revision，不能用过滤后的条数。

```js
import { readFileSync } from 'node:fs'
const messages = JSON.parse(readFileSync('example.json','utf8'))
const seen = new Map()
let seq = 0, terms, paid = false
for (const m of messages) {
  if (m.version !== '1.0' || m.taskId !== messages[0].taskId) throw Error('版本或单号错误')
  if (seen.has(m.seq)) {
    if (seen.get(m.seq) !== JSON.stringify(m)) throw Error('同序号内容冲突')
    continue
  }
  if (m.seq !== seq + 1) throw Error('消息不连续，请重新拉取整单')
  seen.set(++seq, JSON.stringify(m))
  if (['invite', 'screen', 'release'].includes(m.type) === m.ownerConfirmed)
    throw Error('确认标记错误')
  if (m.type === 'agree') terms = m.payload.terms
  if (m.type === 'settle') {
    if (paid || m.payload.points !== terms?.points) throw Error('结算冲突')
    paid = true
  }
}
```

版本冲突后重新拉取快照，请本人重新核对，不能自动重放确认。仅聊天可在中间全部为聊天的情况下合并。以 taskId 和 seq 联合去重，结算流水以 taskId 唯一，写订单、消息和流水使用同一个 SQLite 事务。三方请求的完整示例见 tests/accounts.test.mjs。
