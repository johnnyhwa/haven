import type { SkinId } from '../api'

export const skins = {
  boat: { title: '潮汐小艇', active: '潜水中', rest: '已回船', start: '下潜', stop: '上浮回船', log: '航海日志', mark: '下潜轨迹' },
  sonar: { title: '深海舷窗', active: '探照灯亮', rest: '已浮出', start: '点亮出发', stop: '关灯上浮', log: '声呐记录', mark: '声呐回波' },
  cafe: { title: '码头食堂', active: '出海中', rest: '已开灯', start: '挂上出海牌', stop: '回港点灯', log: '码头账本', mark: '靠港票根' },
  farm: { title: '田边小屋', active: '在田里', rest: '已回屋', start: '拎壶出门', stop: '放壶回屋', log: '农事账本', mark: '灌溉水渠' },
  inn: { title: '边境旅店', active: '任务中', rest: '已回城', start: '领取任务', stop: '炉石回城', log: '任务日志', mark: '任务战旗' },
} satisfies Record<SkinId, {
  title: string; active: string; rest: string; start: string; stop: string; log: string; mark: string
}>

export const skinIds = Object.keys(skins) as SkinId[]
