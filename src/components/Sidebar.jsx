import {LayoutDashboard, Users, ReceiptText, BellRing, Mic, Settings, Store, BookOpen, ChevronRight} from 'lucide-react';

const items = [
  ['dashboard','Dashboard',LayoutDashboard,'Home'],
  ['customers','Customers',Users],
  ['transactions','Transactions',ReceiptText,'Ledger'],
  ['recovery','Collections',BellRing],
  ['voice','Voice entry',Mic,'Voice']
];

export default function Sidebar({activeTab,onNavigate,overdueCount,shopName,dbMode,onOpenVoice,onEditShopName}) {
  return <aside className="rail">
    <div className="brand"><BookOpen size={25}/>UdhaarEase</div>
    <button className="shop" onClick={onEditShopName}><Store size={18}/><span className="truncate">{shopName}</span><ChevronRight size={15}/></button>
    <nav aria-label="Main navigation">
      {items.map(([id,label,Icon,short])=>
        <button key={id} aria-current={id===activeTab?'page':undefined}
          onClick={id==='voice'?onOpenVoice:()=>onNavigate(id)}>
          <Icon size={18}/><span className="hidden lg:inline">{label}</span><span className="lg:hidden">{short||label}</span>
          {id==='recovery' && overdueCount>0 && <small>{overdueCount}</small>}
        </button>)}
    </nav>
    <footer><button onClick={onEditShopName}><Settings size={18}/>Settings</button>
      <p><i/>{dbMode==='mongodb_atlas'?'Connected to Atlas':'Local storage'}</p>
    </footer>
  </aside>
}
