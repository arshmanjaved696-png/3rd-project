import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const serviceChoices = new Set([
  'Wedding Hall Booking','Wedding Hall Decoration','Wedding Stage Decoration','Mehndi Decoration',
  'Barat Decoration','Walima Decoration','Bridal Car Rental','Bridal Car Decoration','Luxury Car Rental',
  'Birthday Event','Engagement Event','Corporate Event','Complete Wedding Management','Other'
]);
const budgetChoices = new Set(['Under Rs. 50,000','Rs. 50,000â€“100,000','Rs. 100,000â€“250,000','Rs. 250,000â€“500,000','Rs. 500,000â€“1,000,000','Above Rs. 1,000,000','I need a quotation first']);
const hallChoices = new Set(['Indoor','Outdoor','Marquee','Banquet Hall','Garden']);
const eventChoices = new Set(['Mehndi','Barat','Walima','Nikkah','Other']);
const styleChoices = new Set(['Luxury','Modern','Traditional','Minimal','Floral','Custom']);
const validEmail = v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const validPhone = v => /^[+()\d .-]{7,40}$/.test(v);
const answer = v => v === 'Yes' ? true : v === 'No' ? false : null;

export async function handleProjectRoute({ req,res,path,db,projectUploadDir,limited,body,clean,validEventDate,fail,send,requireAdmin }) {
  if (req.method==='POST' && path==='/api/project-requests') {
    if(limited(req,'project-request',5,3600000)){fail(res,429,'Please wait before submitting another project request.');return true;}
    const x=await body(req,18_000_000),service=clean(x.service,100),name=clean(x.name,120),phone=clean(x.phone,40),whatsapp=clean(x.whatsapp,40),email=clean(x.email,180),city=clean(x.city,100),date=clean(x.event_date,10),budget=clean(x.budget,80),instructions=clean(x.instructions,3000),details=x.details&&typeof x.details==='object'&&!Array.isArray(x.details)?x.details:{};
    if(!serviceChoices.has(service)||name.length<2||!validPhone(phone)||!validPhone(whatsapp)||!validEmail(email)||city.length<2||!validEventDate(date)||!budgetChoices.has(budget)){fail(res,400,'Check your service, name, phone, WhatsApp number, city, event date and budget.');return true;}
    const val=(key,max=160)=>clean(details[key],max), bool=(key)=>{const a=answer(details[key]);return a};
    const hall=service==='Wedding Hall Booking', car=/Car Rental/.test(service), decoration=/Decoration/.test(service);
    const safeDetails={service, event_date:date, time:val('time',10), city, budget};
    if(hall){const type=val('hall_type',40),guests=Number(details.guests),event=val('event_type',40),location=val('preferred_location',200),needs=bool('decoration_needed');if(!hallChoices.has(type)||!Number.isSafeInteger(guests)||guests<1||guests>100000||!eventChoices.has(event)||!location||needs===null){fail(res,400,'Complete the wedding hall type, guest count, event type, preferred area and decoration preference.');return true;}safeDetails.hall_type=type;safeDetails.guests=guests;safeDetails.event_type=event;safeDetails.preferred_location=location;safeDetails.decoration_needed=needs;}
    if(decoration){const area=val('decoration_area',300),style=val('decoration_style',40),colours=val('colours',160),stage=bool('stage_required'),flowers=bool('flowers_required'),lighting=bool('lighting_required');if(!area||!styleChoices.has(style)||!colours||stage===null||flowers===null||lighting===null){fail(res,400,'Complete the decoration area, style, colours and yes/no decoration options.');return true;}safeDetails.decoration_area=area;safeDetails.decoration_style=style;safeDetails.colours=colours;safeDetails.stage_required=stage;safeDetails.flowers_required=flowers;safeDetails.lighting_required=lighting;}
    if(car){const model=val('car_name',160),rentalDate=clean(details.rental_date,10)||date,duration=Number(details.duration_hours),pickup=val('pickup_location',200),destination=val('destination',200);if(!model||!validEventDate(rentalDate)||!Number.isSafeInteger(duration)||duration<1||duration>168||!pickup||!destination){fail(res,400,'Complete the car, rental date, duration, pickup location and destination.');return true;}if(model!=='I will decide with Hassan Group'&&!db.prepare("SELECT id FROM services WHERE name=? AND available=1 AND (lower(category) LIKE '%car%' OR lower(name) LIKE '%car%' OR lower(name) LIKE '%vehicle%')").get(model)){fail(res,400,'Choose a currently available car service from the list.');return true;}safeDetails.car_name=model;safeDetails.rental_date=rentalDate;safeDetails.duration_hours=duration;safeDetails.pickup_location=pickup;safeDetails.destination=destination;}
    if(!hall&&!car&&!decoration){const location=val('event_location',200);if(!location){fail(res,400,'Enter your preferred event venue or area.');return true;}safeDetails.event_location=location;}
    const time=safeDetails.time;if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){fail(res,400,'Enter an event time in 24-hour format.');return true;}
    const uploads=Array.isArray(x.photos)?x.photos.slice(0,3):[];if(Array.isArray(x.photos)&&x.photos.length>3){fail(res,400,'Upload up to 3 inspiration photos.');return true;}
    const photoIds=[];
    try{
      for(const photo of uploads){if(!photo||typeof photo.data!=='string'||photo.data.length>5_700_000){throw Object.assign(new Error('Each photo must be 4 MB or smaller.'),{status:413});}const match=photo.data.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);if(!match)throw Object.assign(new Error('Upload a JPG, PNG or WebP inspiration photo.'),{status:400});const buffer=Buffer.from(match[2],'base64');if(!buffer.length||buffer.length>4*1024*1024)throw Object.assign(new Error('Each photo must be 4 MB or smaller.'),{status:413});const ext=match[1]==='jpeg'?'jpg':match[1],valid=ext==='jpg'?buffer[0]===0xff&&buffer[1]===0xd8:ext==='png'?buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP';if(!valid)throw Object.assign(new Error('The photo does not match its image format.'),{status:400});const file=`${randomUUID()}.${ext}`;writeFileSync(join(projectUploadDir,file),buffer,{flag:'wx',mode:0o600});photoIds.push(file);}
      const id=randomUUID(),projectId=`PRJ-${randomUUID().toUpperCase()}`,eventLocation=hall?safeDetails.preferred_location:city;safeDetails.photos=photoIds;
      db.prepare('INSERT INTO inquiries(id,service_id,service_name,customer_name,phone,whatsapp,email,event_date,location,requirements,project_details,booking_ref,created_at) VALUES(?,NULL,?,?,?,?,?,?,?,?,?,?,?)').run(id,service,name,phone,whatsapp,email||null,date,eventLocation,instructions,JSON.stringify(safeDetails),projectId,new Date().toISOString());
      send(res,201,{request_id:projectId,message:'Your project request has been sent. Hassan Group will contact you to discuss the next steps.'});return true;
    }catch(error){for(const file of photoIds){try{unlinkSync(join(projectUploadDir,file));}catch{}}if(error.status){fail(res,error.status,error.message);return true;}throw error;}
  }
  if(req.method==='GET'&&path.startsWith('/api/admin/project-photos/')){
    if(!requireAdmin(req,res,false))return true;const file=path.slice('/api/admin/project-photos/'.length);if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(file)){fail(res,404,'Photo not found.');return true;}try{const data=readFileSync(join(projectUploadDir,file)),mime=file.endsWith('.jpg')?'image/jpeg':file.endsWith('.png')?'image/png':'image/webp';res.writeHead(200,{'content-type':mime,'cache-control':'private, no-store','x-content-type-options':'nosniff','content-length':data.length});res.end(data);}catch{fail(res,404,'Photo not found.');}return true;
  }
  if(req.method==='DELETE'&&path.startsWith('/api/admin/inquiries/')){
    if(!requireAdmin(req,res,true))return true;const id=path.slice('/api/admin/inquiries/'.length),row=db.prepare('SELECT project_details FROM inquiries WHERE id=?').get(id);if(!row){fail(res,404,'Inquiry not found.');return true;}const result=db.prepare('DELETE FROM inquiries WHERE id=?').run(id);if(!result.changes){fail(res,404,'Inquiry not found.');return true;}try{for(const file of JSON.parse(row.project_details||'{}').photos||[])if(/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(file))unlinkSync(join(projectUploadDir,file));}catch{}send(res,200,{ok:true});return true;
  }
  return false;
}

