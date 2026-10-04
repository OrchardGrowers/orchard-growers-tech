import {it,expect,vi,beforeEach} from "vitest";
const mocks=vi.hoisted(()=>({get:vi.fn(),upload:vi.fn(),urls:vi.fn()}));
vi.mock("axios",()=>({default:{get:mocks.get}}));
vi.mock("./cloudinaryService.js",()=>({getCloudinaryPrivateDownloadUrls:mocks.urls,uploadBufferToCloudinary:mocks.upload}));
import sharp from "sharp";
import {liveFaceProfileUpdate} from "./kycLiveFaceProfile.js";
const args=(roleType="buyer")=>({roleType,userId:"u",documents:[{label:"liveFace",publicId:`efruitmandi/kyc/${roleType}/u/face`,url:"private"}],captures:[{label:"liveFace"}]});
beforeEach(()=>{vi.clearAllMocks();mocks.urls.mockReturnValue(["signed-private-download"]);mocks.upload.mockResolvedValue({secure_url:"public-avatar"});});
it.each(["buyer","grower"])("derives a small avatar using canonical %s storage",async role=>{
 mocks.get.mockResolvedValue({data:await sharp({create:{width:960,height:1280,channels:3,background:"white"}}).jpeg().toBuffer()});
 expect(await liveFaceProfileUpdate(args(role))).toEqual({[role==="buyer"?"buyerAvatarUrl":"avatarUrl"]:"public-avatar"});
 const [file,options]=mocks.upload.mock.calls[0];const image=await sharp(file.buffer).metadata();
 expect(Math.max(image.width,image.height)).toBe(512);expect(image.format).toBe("jpeg");expect(options.folder).toBe(`efruitmandi/${role==="buyer"?"buyers":"growers"}`);
});
it('does nothing without a validated new face, including Driver',async()=>{
 expect(await liveFaceProfileUpdate({...args(),captures:[]})).toEqual({});
 expect(await liveFaceProfileUpdate(args("driver"))).toEqual({});expect(mocks.get).not.toHaveBeenCalled();expect(mocks.upload).not.toHaveBeenCalled();
});
it('rejects foreign ownership and keeps signed data out of errors',async()=>{
 await expect(liveFaceProfileUpdate({...args(),userId:"someone-else"})).rejects.toThrow("profile photo");expect(mocks.get).not.toHaveBeenCalled();
 mocks.get.mockRejectedValue(new Error("secret signed URL"));await expect(liveFaceProfileUpdate(args())).rejects.toThrow("profile photo");expect(mocks.upload).not.toHaveBeenCalled();
});
it('reports avatar upload failure rather than success',async()=>{
 mocks.get.mockResolvedValue({data:await sharp({create:{width:800,height:800,channels:3,background:"white"}}).jpeg().toBuffer()});mocks.upload.mockRejectedValue(new Error("private"));
 await expect(liveFaceProfileUpdate(args())).rejects.toMatchObject({statusCode:503});
});
