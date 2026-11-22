export interface ChecklistShopItem {
  id: string;
  name: string;
  description: string;
  price: number;
  icon: string;
}

/** 清单积分商城：与云端头像框积分分开，使用本地清单积分。 */
export const CHECKLIST_SHOP_ITEMS: ChecklistShopItem[] = [
  {
    id: 'badge-early',
    name: '早起徽章',
    description: '挂在个人页的清单徽章',
    price: 40,
    icon: '🌅'
  },
  {
    id: 'badge-streak',
    name: '连击徽章',
    description: '连续完成 7 天的证明',
    price: 80,
    icon: '🔥'
  },
  {
    id: 'theme-forest',
    name: '森林主题',
    description: '清单页改用森林配色',
    price: 120,
    icon: '🌲'
  },
  {
    id: 'pet-snack',
    name: '宠物零食',
    description: '给清单宠物加一份零食',
    price: 30,
    icon: '🍬'
  }
];
