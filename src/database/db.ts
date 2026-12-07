import Dexie, {type Table} from 'dexie'; import type {EncryptedEnvelope,Audit} from '../types';
class MScreenDB extends Dexie {records!:Table<EncryptedEnvelope,string>; metadata!:Table<{key:string;value:string},string>; audit!:Table<Audit,string>; constructor(){super('mscreen-r-local');this.version(1).stores({records:'id,updatedAt',metadata:'key',audit:'id,at,action'});this.version(2).stores({records:'id,kind,updatedAt',metadata:'key',audit:'id,at,action'});}}
export const db=new MScreenDB();
