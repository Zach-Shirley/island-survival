import sys; from PIL import Image
o,c,*f=sys.argv[1:]; c=int(c); im=[Image.open('shots/'+x+'.jpg') for x in f]; w=900 if c==2 else 640; im=[i.resize((w,int(i.height*w/i.width))) for i in im]; h=im[0].height; r=(len(im)+c-1)//c; S=Image.new('RGB',(w*c,h*r)); [S.paste(i,((k%c)*w,(k//c)*h)) for k,i in enumerate(im)]; S.save('shots/'+o+'.jpg',quality=86)
