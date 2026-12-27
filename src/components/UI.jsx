import {useEffect, useRef, forwardRef} from 'react';
import {motion, animate, useReducedMotion, AnimatePresence} from 'framer-motion';
import {formatINR} from '../utils/format';

export const spring={type:'spring',stiffness:430,damping:31};
export const rise={hidden:{opacity:0,y:9},visible:{opacity:1,y:0,transition:spring}};
export const stagger={hidden:{},visible:{transition:{staggerChildren:.055}}};

export const Button=forwardRef(function Button(props,ref){
  const reduced=useReducedMotion();
  return <motion.button type="button" ref={ref} transition={spring}
    whileTap={reduced||props.disabled?undefined:{scale:.97}} {...props}/>;
});

export function Card({children,className='',...props}){
  return <motion.section variants={rise} className={'panel '+className} {...props}>{children}</motion.section>;
}

export function Table({children,...props}){
  return <table {...props}>{children}</table>;
}

export function Initials({name}){
  return <span aria-hidden="true" className="initials">{name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toUpperCase()}</span>;
}

export function Counter({value,money=true}){
  const el=useRef(null), previous=useRef(value);
  const reduced=useReducedMotion();
  const format=money?formatINR:String;
  useEffect(()=>{
    const start=previous.current;
    previous.current=value;
    if(reduced || start===value) return;
    const animation=animate(start,value,{duration:.45,ease:'easeOut',
      onUpdate:n=>{if(el.current)el.current.textContent=format(Math.round(n))},
      onComplete:()=>{if(el.current)el.current.textContent=format(value)}
    });
    return ()=>animation.stop();
  },[value,reduced,format]);
  return <strong ref={el} aria-label={format(value)}>{format(value)}</strong>;
}

export function Overlay({open,children}){
  const reduced=useReducedMotion();
  return <AnimatePresence>{open && <motion.div className="overlay-layer"
    initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.15}}>
    {children}
  </motion.div>}</AnimatePresence>;
}

export function Sheet({children,...props}){
  return <motion.div initial={{y:20,scale:.985}} animate={{y:0,scale:1}}
    exit={{y:12,scale:.99}} transition={spring} {...props}>{children}</motion.div>;
}

export function Waveform({listening}){
  const reduced=useReducedMotion();
  return <div aria-hidden="true" className="wave">
    {Array.from({length:37},(_,i)=><motion.i key={i}
      animate={{scaleY:listening&&!reduced?[.24,1,.4,.7,.24]:.35,backgroundColor:listening?'#214F38':'#94a59a'}}
      transition={listening&&!reduced?{duration:.65+i%5*.09,repeat:Infinity,delay:(i%7)*.04}:{duration:.1}}
      style={{height:5+Math.abs(Math.sin(i*2.4))*21}}/>)}
  </div>;
}

export function Skeleton(){
  const reduced=useReducedMotion();
  return <div className="skeleton" role="status" aria-label="Loading ledger">
    {[0,1,2,3].map(i=><motion.i key={i} animate={{opacity:reduced?1:[.55,1,.55]}}
      transition={{duration:1.35,delay:i*.1,repeat:reduced?0:Infinity}}/>)}
  </div>;
}
