import { LayoutDashboard, Eye, TrendingUp, FlaskConical, ClipboardList, Layers, ShoppingCart, History, Wallet, CalendarRange, Bell, Flag, FileText, AlertOctagon, Database, Gauge, Boxes, ShieldAlert, Cog, PiggyBank, GitCompare } from 'lucide-react'
import type { ComponentType } from 'react'

export interface NavItem { path: string; title: string; icon: ComponentType<{ size?: number }> }
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Stock', items: [
    { path: '/', title: 'Overview (turnover)', icon: LayoutDashboard },
    { path: '/visibility', title: 'Visibility', icon: Eye },
    { path: '/idle', title: 'Idle and obsolete', icon: Layers },
    { path: '/mtd-ytd', title: 'MTD / YTD', icon: CalendarRange },
  ] },
  { group: 'Forecast', items: [
    { path: '/forecast', title: 'Demand forecast', icon: TrendingUp },
    { path: '/backtest', title: 'Backtest and correction', icon: FlaskConical },
    { path: '/requirements', title: 'Requirement forecast', icon: ClipboardList },
  ] },
  { group: 'Act', items: [
    { path: '/reorder', title: 'Reorder and PR workflow', icon: ShoppingCart },
    { path: '/rop', title: 'ROP history', icon: History },
    { path: '/criticality', title: 'Criticality score', icon: ShieldAlert },
    { path: '/mrp', title: 'MRP eligibility', icon: Cog },
    { path: '/savings', title: 'Savings', icon: PiggyBank },
    { path: '/alerts', title: 'Alerts', icon: AlertOctagon },
    { path: '/notifications', title: 'Notifications', icon: Bell },
  ] },
  { group: 'Plan and report', items: [
    { path: '/budget', title: 'Budget and plan', icon: Wallet },
    { path: '/kpis', title: 'KPIs', icon: Gauge },
    { path: '/now-vs-baseline', title: 'Now vs baseline', icon: GitCompare },
    { path: '/milestones', title: 'Milestones', icon: Flag },
    { path: '/reports', title: 'Reports', icon: FileText },
    { path: '/data', title: 'Data quality', icon: Database },
    { path: '/materials', title: 'All materials', icon: Boxes },
  ] },
]
