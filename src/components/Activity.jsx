import {memo,useMemo,useState} from 'react';
import {BarChart,Bar,CartesianGrid,Tooltip,XAxis,YAxis,ResponsiveContainer} from 'recharts';
import {motion,useReducedMotion} from 'framer-motion';
import {formatINR,formatShortDate,addDaysISO} from '../utils/format';
import {Card} from './UI';

function Column({x,y,width,height,fill,index}){
  const reduced=useReducedMotion();
  if(!height)return null;
  return <motion.rect x={x} y={y} width={width} height={height} fill={fill}
    rx={Math.min(4,height/2)} style={{transformOrigin:'center bottom',transformBox:'fill-box'}}
    initial={reduced?false:{scaleY:0}} animate={{scaleY:1}}
    transition={{duration:.35,delay:index*.035,ease:'easeOut'}}/>;
}

function Details({active,payload}){
  const row=payload?.[0]?.payload;
  if(!active||!row)return null;
  return <div className="chart-tip">
    <b>{row.start!==row.end && formatShortDate(row.start)+' – '}{formatShortDate(row.end)}</b>
    <p>Udhaar {formatINR(row.udhaar)}</p><p>Payments {formatINR(row.payment)}</p>
  </div>;
}

export default memo(function Activity({transactions}){
  const [span,setSpan]=useState(()=>transactions.some(t=>t.date>=addDaysISO(-6))?1:4);
  const data=useMemo(()=>{
    const rows=Array.from({length:7},(_,i)=>({
      start:addDaysISO((i-7)*span+1),end:addDaysISO((i-6)*span),payment:0,udhaar:0
    }));
    for(const t of transactions){
      const row=rows.find(r=>t.date>=r.start&&t.date<=r.end);
      if(row)row[t.type]+=Number(t.amount);
    }
    return rows;
  },[transactions,span]);
  return <Card className="activity">
    <header><h2>Transaction activity</h2>
      <select aria-label="Activity period" value={span} onChange={e=>setSpan(Number(e.target.value))}>
        {[1,2,4,13].map(n=><option key={n} value={n}>Last {n*7} days</option>)}
      </select>
    </header>
    <div className="legend"><i/>Udhaar<i/>Payments</div>
    {data.some(d=>d.udhaar||d.payment)?<div className="chart">
      <ResponsiveContainer width="100%" height="100%" debounce={60}>
        <BarChart data={data} key={span} margin={{top:14,right:6,left:0,bottom:0}} barGap={3}>
          <CartesianGrid vertical={false} stroke="#e3e8df" strokeDasharray="4 4"/>
          <XAxis dataKey="end" tickFormatter={formatShortDate} tickLine={false} axisLine={false} tickMargin={10} minTickGap={4}/>
          <YAxis tickFormatter={formatINR} width="auto" tickLine={false} axisLine={false} tickMargin={10}/>
          <Tooltip content={<Details/>} cursor={{fill:'#f4f7ef'}} isAnimationActive={false}/>
          <Bar dataKey="udhaar" fill="#214F38" shape={<Column/>} isAnimationActive={false} maxBarSize={27}/>
          <Bar dataKey="payment" fill="#a3ca62" shape={<Column/>} isAnimationActive={false} maxBarSize={27}/>
        </BarChart>
      </ResponsiveContainer>
    </div>:<p className="py-16 text-center text-muted">No entries in the last {span*7} days.</p>}
  </Card>;
});
