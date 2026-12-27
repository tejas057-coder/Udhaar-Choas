import {useState} from 'react';
import {motion,AnimatePresence} from 'framer-motion';
import {Menu,X} from 'lucide-react';
import useDialog from './useDialog';
import {Button,spring} from './UI';
import {LayoutDashboard, Users, ReceiptText, BellRing, Mic, Settings, Store, BookOpen, ChevronRight} from 'lucide-react';

const items = [
  ['dashboard','Dashboard',LayoutDashboard,'Home'],
  ['customers','Customers',Users],
  ['transactions','Transactions',ReceiptText,'Ledger'],
  ['recovery','Collections',BellRing],
  ['voice','Voice entry',Mic,'Voice']
];

export default function Sidebar({activeTab,onNavigate,overdueCount,shopName,dbMode,onOpenVoice,onEditShopName}) {
  const [open,setOpen]=useState(false);
  const ref=useDialog(open,()=>setOpen(false));
  const choose=id=>{
    setOpen(false);
    if(id==='voice')onOpenVoice();
    else if(id==='settings')onEditShopName();
    else onNavigate(id);
  };
  return <>
    <Button className="menu-trigger lg:hidden" aria-label="Open menu" aria-expanded={open} onClick={()=>setOpen(true)}><Menu size={20}/></Button>
    <AnimatePresence>{open && <motion.div className="menu-mask" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={()=>setOpen(false)}>
      <motion.aside ref={ref} role="dialog" aria-label="Shop menu" aria-modal="true" tabIndex={-1} onClick={e=>e.stopPropagation()}
        initial={{x:'-100%'}} animate={{x:0}} exit={{x:'-100%'}} transition={spring}>
        <Button onClick={()=>setOpen(false)} aria-label="Close menu"><X size={18}/>{shopName}</Button>
        {items.map(([id,label,Icon])=><Button key={id} aria-current={activeTab===id?'page':undefined} onClick={()=>choose(id)}><Icon size={18}/>{label}</Button>)}
        <Button onClick={()=>choose('settings')}><Settings size={18}/>Settings</Button>
      </motion.aside>
    </motion.div>}</AnimatePresence>
    <aside className="rail">
    <div className="brand"><BookOpen size={25}/>UdhaarEase</div>
    <Button className="shop" onClick={onEditShopName}><Store size={18}/><span>{shopName}</span><ChevronRight size={15}/></Button>
    <nav aria-label="Main navigation">
      {items.map(([id,label,Icon,short])=>
        <Button key={id} aria-current={id===activeTab?'page':undefined}
          onClick={id==='voice'?onOpenVoice:()=>onNavigate(id)}>
          {activeTab===id && <motion.i className="selected-nav" layoutId="nav" transition={spring}/>}
          <Icon size={18}/><span className="hidden lg:inline">{label}</span><span className="lg:hidden">{short||label}</span>
          {id==='recovery' && overdueCount>0 && <small>{overdueCount}</small>}
        </Button>)}
    </nav>
    <footer><Button onClick={onEditShopName}><Settings size={18}/>Settings</Button>
      <p><i/>{dbMode==='mongodb_atlas'?'Connected to Atlas':'Local database'}</p>
    </footer>
  </aside></>
}
