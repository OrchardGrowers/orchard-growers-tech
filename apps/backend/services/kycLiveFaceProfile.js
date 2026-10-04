import axios from "axios";
import sharp from "sharp";
import { getCloudinaryPrivateDownloadUrls, uploadBufferToCloudinary } from "./cloudinaryService.js";

// Called only after validateNewKycCaptures has verified ownership and image content.
export async function liveFaceProfileUpdate({roleType,userId,documents,captures}) {
  if(!["buyer","grower"].includes(roleType) || !captures?.some(c=>c.label==="liveFace"))return {};
  if(typeof documents==="string")documents=JSON.parse(documents);
  const face=documents?.find(d=>d.label==="liveFace");
  try {
    if(!face?.publicId?.startsWith(`efruitmandi/kyc/${roleType}/${userId}/`))throw new Error();
    let bytes;
    for(const url of getCloudinaryPrivateDownloadUrls(face.url)) {
      try {const response=await axios.get(url,{responseType:"arraybuffer",timeout:12000,maxContentLength:10*1024*1024,maxRedirects:0});bytes=Buffer.from(response.data);break;}catch{}
    }
    if(!bytes)throw new Error();
    // Publish only a small re-encoded avatar, never the private raw KYC URL/image.
    const buffer=await sharp(bytes,{limitInputPixels:25000000}).rotate().resize(512,512,{fit:"inside",withoutEnlargement:true}).jpeg({quality:85}).toBuffer();
    const uploaded=await uploadBufferToCloudinary({buffer,mimetype:"image/jpeg"},{folder:`efruitmandi/${roleType==="buyer"?"buyers":"growers"}`,resourceType:"image"});
    if(!uploaded?.secure_url)throw new Error();
    return {[roleType==="buyer"?"buyerAvatarUrl":"avatarUrl"]:uploaded.secure_url};
  } catch {throw Object.assign(new Error("Face image could not be saved as your profile photo. Please retry."),{statusCode:503});}
}
