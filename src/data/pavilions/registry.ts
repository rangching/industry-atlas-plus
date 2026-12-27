import type { ComponentType } from 'react'
import type { Bi, LearnPack, Pavilion } from '../schema'

export type PavilionEntry = {
  slug: string; ready: boolean; name: Bi;
  /** 首頁用：這一館回答的問題 */
  ask: Bi; machine: Bi; campus: Bi; lab: Bi
  load?: () => Promise<{ default: Pavilion }>
  /** 教學包：入門說明、預測題、測驗回看、討論題 */
  learn?: () => Promise<{ default: LearnPack }>
  /** 首屏提醒（選填） */
  notice?: Bi
  /** 延伸內容：接在產業鏈之後的一段，延遲載入（選填） */
  extra?: { title: Bi; nav: Bi; load: () => Promise<{ default: ComponentType }> }
}
const b = (zh: string, en: string): Bi => ({ zh, en })

/** 館別登錄表：新增一館＝補 <slug>.json、3D 模組（src/three/pavilions/registry.ts），再把 ready 改成 true */
export const PAVILIONS: PavilionEntry[] = [
  { slug: 'semiconductor', ready: true, name: b('半導體', 'Semiconductors'), ask: b('晶片上的細線是怎麼印上去的？', 'How are the fine lines on a chip printed?'), machine: b('EUV 微影機', 'EUV scanner'), campus: b('晶圓廠', 'Wafer fab'), lab: b('解析度實驗', 'Resolution lab'), load: () => import('./semiconductor.json') as never, learn: () => import('../learn/semiconductor.json') as never },
  { slug: 'ai-server', ready: true, name: b('AI 伺服器', 'AI Servers'), ask: b('你問 AI 一個問題，答案在哪裡算出來？為什麼那麼燙？', 'Where is an AI’s answer computed, and why does it run so hot?'), machine: b('液冷機櫃', 'Liquid-cooled rack'), campus: b('資料中心', 'Data center'), lab: b('冷卻流量', 'Cooling flow'), load: () => import('./ai-server.json') as never, learn: () => import('../learn/ai-server.json') as never },
  { slug: 'optical', ready: true, name: b('光通訊', 'Optical Communications'), ask: b('影片和訊息怎麼變成光，跑過幾十公里？', 'How do videos and messages become light and travel tens of kilometers?'), machine: b('光模組', 'Optical module'), campus: b('光模組廠', 'Module factory'), lab: b('光能走多遠', 'How far light goes'), load: () => import('./optical.json') as never, learn: () => import('../learn/optical.json') as never },
  { slug: 'grid-power', ready: true, name: b('重電電網', 'Power Grid'), ask: b('電從發電廠到你家，為什麼要先升壓再降壓？', 'Why is power stepped up and then down on its way to your home?'), machine: b('電力變壓器', 'Power transformer'), campus: b('變電所', 'Substation'), lab: b('線路損耗', 'Line loss'), load: () => import('./grid-power.json') as never, learn: () => import('../learn/grid-power.json') as never },
  { slug: 'humanoid-robot', ready: true, name: b('人形機器人', 'Humanoid Robots'), ask: b('機器人怎麼站穩、怎麼舉起一箱東西？', 'How does a robot keep its balance and lift a box?'), machine: b('全身關節', 'Joints and actuators'), campus: b('組裝測試場', 'Assembly and testing'), lab: b('減速比', 'Gear ratio'), load: () => import('./humanoid-robot.json') as never, learn: () => import('../learn/humanoid-robot.json') as never },
  { slug: 'leo-satellite', ready: true, name: b('低軌衛星', 'LEO Satellites'), ask: b('山上、海上沒有基地台，怎麼上網？', 'How can you get online at sea or in the mountains?'), machine: b('通訊衛星', 'Comms satellite'), campus: b('發射與地面站', 'Launch and ground'), lab: b('軌道延遲', 'Orbit latency'), load: () => import('./leo-satellite.json') as never, learn: () => import('../learn/leo-satellite.json') as never },
  { slug: 'drone', ready: true, name: b('無人機', 'Drones'), ask: b('沒有翅膀的無人機，為什麼能停在空中？', 'How can a drone with no wings hang in the air?'), machine: b('多旋翼機', 'Multirotor'), campus: b('製造試飛場', 'Build and flight range'), lab: b('能飛多久', 'Flight time'), load: () => import('./drone.json') as never, learn: () => import('../learn/drone.json') as never },
  { slug: 'quantum', ready: true, name: b('量子計算', 'Quantum Computing'), ask: b('量子電腦為什麼要住在比太空還冷的冰箱裡？', 'Why does a quantum computer live in a fridge colder than space?'), machine: b('稀釋冷凍機', 'Dilution refrigerator'), campus: b('量子運算中心', 'Quantum center'), lab: b('算對的機會', 'Odds of a right answer'), load: () => import('./quantum.json') as never, learn: () => import('../learn/quantum.json') as never },
  { slug: 'defense', ready: true, name: b('軍工國防', 'Aerospace and Defense'), ask: b('一架教練機要多少零件和工廠才做得出來？', 'How many parts and factories does it take to build a trainer jet?'), machine: b('教練機與引擎', 'Trainer jet and engine'), campus: b('航太與造船', 'Aerospace and shipyard'), lab: b('雷達距離', 'Radar range'), load: () => import('./defense.json') as never, learn: () => import('../learn/defense.json') as never },
  { slug: 'biomedical', ready: true, name: b('生技醫療', 'Biotech and Healthcare'), ask: b('藥是怎麼用活細胞「養」出來的？', 'How are medicines grown with living cells?'), machine: b('生物反應器', 'Bioreactor'), campus: b('生技園區', 'Biotech park'), lab: b('血中濃度', 'Drug level in blood'), load: () => import('./biomedical.json') as never, learn: () => import('../learn/biomedical.json') as never, notice: b('教學用，不是醫療建議。', 'For teaching only. Not medical advice.'), extra: { title: b('新藥怎麼上市、法規怎麼走、產值怎麼算', 'How drugs reach the market, how the rules work, how output is counted'), nav: b('上市與法規', 'Approval and rules'), load: () => import('../../features/biomedical/Extra') } },
  { slug: 'petrochemical', ready: true, name: b('石化塑膠', 'Petrochemicals'), ask: b('黑黑的原油，怎麼變成手上的塑膠杯？', 'How does crude oil become a plastic cup?'), machine: b('射出成型機', 'Molding machine'), campus: b('石化園區', 'Plant complex'), lab: b('冷卻時間', 'Cooling time'), load: () => import('./petrochemical.json') as never, learn: () => import('../learn/petrochemical.json') as never },
  { slug: 'steel', ready: true, name: b('鋼鐵', 'Steel'), ask: b('一堆廢鐵，怎麼變回一根新的鋼筋？', 'How does a heap of scrap become new steel bar?'), machine: b('電弧爐', 'Arc furnace'), campus: b('煉鋼廠', 'Steel mill'), lab: b('一爐用多少電', 'Power per heat'), load: () => import('./steel.json') as never, learn: () => import('../learn/steel.json') as never },
  { slug: 'quake-building', ready: true, name: b('耐震建築', 'Seismic Buildings'), ask: b('地震來的時候，高樓怎麼搖而不倒？', 'How does a tower sway in an earthquake without falling?'), machine: b('耐震高樓', 'Seismic tower'), campus: b('工地與振動台', 'Site and lab'), lab: b('共振與隔震', 'Resonance'), load: () => import('./quake-building.json') as never, learn: () => import('../learn/quake-building.json') as never, notice: b('教學示意，不可作為設計或安全評估依據。', 'For teaching only. Not a basis for design or safety assessment.') },
  { slug: 'food-beverage', ready: true, name: b('食品飲料', 'Food and Beverage'), ask: b('不加防腐劑的瓶裝茶，為什麼放得住？', 'How does bottled tea keep without preservatives?'), machine: b('無菌充填線', 'Aseptic filling line'), campus: b('飲料廠', 'Beverage plant'), lab: b('殺菌溫度', 'Sterilization'), load: () => import('./food-beverage.json') as never, learn: () => import('../learn/food-beverage.json') as never, notice: b('教學用，不可當成食品加工或家庭保存的依據。', 'For teaching only. Not a guide to food processing or home preserving.') },
  { slug: 'electric-vehicle', ready: true, name: b('電動車', 'Electric Vehicles'), ask: b('電池裡的電，怎麼變成輪子的力氣？', 'How does battery power turn the wheels?'), machine: b('底盤與電驅', 'Chassis and e-drive'), campus: b('整車工廠', 'Car plant'), lab: b('車速與續航', 'Speed and range'), load: () => import('./electric-vehicle.json') as never, learn: () => import('../learn/electric-vehicle.json') as never },
]
/** 已上線的館數，首頁文案用 */
export const READY = PAVILIONS.filter(p => p.ready).length
export const entryOf = (slug: string) => PAVILIONS.find(p => p.slug === slug)
