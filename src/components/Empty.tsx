import {FolderHeart} from 'lucide-react';
export default function Empty({text}:{text:string}){return <div className="empty"><FolderHeart size={30}/><strong>Nothing here yet</strong><span>{text}</span></div>}
