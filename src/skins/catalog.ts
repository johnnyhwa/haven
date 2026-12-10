interface Skin {
  title: string
  active: string
  rest: string
  start: string
  stop: string
  log: string
  mark: string
}

export const baseSkins = {
  boat: { title: '潮汐小艇', active: '潜水中', rest: '已回船', start: '下潜', stop: '上浮回船', log: '航海日志', mark: '下潜轨迹' },
  sonar: { title: '深海舷窗', active: '探照灯亮', rest: '已浮出', start: '点亮出发', stop: '关灯上浮', log: '声呐记录', mark: '声呐回波' },
  cafe: { title: '码头食堂', active: '出海中', rest: '已开灯', start: '挂上出海牌', stop: '回港点灯', log: '码头账本', mark: '靠港票根' },
  farm: { title: '田边小屋', active: '在田里', rest: '已回屋', start: '拎壶出门', stop: '放壶回屋', log: '农事账本', mark: '灌溉水渠' },
  inn: { title: '边境旅店', active: '任务中', rest: '已回城', start: '领取任务', stop: '炉石回城', log: '任务日志', mark: '任务战旗' },
} satisfies Record<string, Skin>

export const skins = {
  ...baseSkins,
  dota: { title: 'Dota 2', active: '刷野中', rest: '已回泉', start: '出门刷野', stop: '回城补给', log: '战局日志', mark: '河道印记' },
  wukong: { title: '黑神话：悟空', active: '探山中', rest: '已回庙', start: '启程探山', stop: '归庙燃灯', log: '西行手记', mark: '山路足迹' },
  space: { title: '宇宙环游', active: '巡航中', rest: '已归港', start: '点火启航', stop: '返航停泊', log: '星航日志', mark: '星轨' },
  sunset: { title: '沙滩日落', active: '漫步中', rest: '已歇脚', start: '沿岸散步', stop: '回到躺椅', log: '潮汐手记', mark: '沙滩足迹' },
  osaka: { title: '大阪夜景', active: '逛街中', rest: '已入店', start: '出门夜游', stop: '回店歇脚', log: '夜游手记', mark: '霓虹倒影' },
} satisfies Record<string, Skin>

export type SkinId = keyof typeof skins
export const skinIds = Object.keys(skins) as SkinId[]
