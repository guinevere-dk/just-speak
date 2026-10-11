"""Render source-derived inert RN trees with Pillow. Approximate layout diagrams,
not browser/native screenshots. No real user/account data or external calls."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts/verification-20261011/bedtime-ui-v31'
FONT = Path('C:/Windows/Fonts/malgun.ttf')
FONT_BOLD = Path('C:/Windows/Fonts/malgunbd.ttf')

def font(size, bold=False):
    return ImageFont.truetype(str(FONT_BOLD if bold else FONT), max(10, round(size)))

def text_value(value):
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return ''.join(text_value(v) for v in value)
    return text_value(value.get('children', []))

def wrap(text, face, width):
    result, line = [], ''
    for char in text:
        if char == '\n':
            result.append(line); line = ''; continue
        if line and face.getlength(line + char) > max(1, width):
            result.append(line); line = char
        else:
            line += char
    return result + [line]

def layout(node, x, y, width, scale, draw=None):
    if isinstance(node, str):
        node = {'type':'Text','children':[node],'style':{}}
    if isinstance(node, list):
        end=y
        for child in node:
            end += layout(child,x,end,width,scale,draw)
        return end-y
    style=node.get('style',{}); kind=node['type']
    if kind=='ScrollView':
        style=node.get('contentStyle',{})
    own_width=style.get('width',width)
    if not isinstance(own_width,(int,float)):
        own_width=width
    own_width=min(width,own_width,style.get('maxWidth',width))
    if style.get('alignSelf')=='center': x+=(width-own_width)/2
    width=own_width
    if kind=='Text':
        face=font(style.get('fontSize',14)*scale,str(style.get('fontWeight','')).isdigit() and int(style.get('fontWeight','0'))>=600)
        line_height=style.get('lineHeight',22)*scale
        lines=wrap(text_value(node.get('children',[])),face,width)
        if draw:
            for i,line in enumerate(lines):
                left=x+(width-face.getlength(line))/2 if style.get('textAlign')=='center' else x
                draw.text((left,y+i*line_height),line,font=face,fill=style.get('color','#1A1A1A'))
        return len(lines)*line_height
    if kind=='TextInput':
        height=max(style.get('minHeight',48),style.get('fontSize',14)*scale+24)
        if draw:
            draw.rounded_rectangle((x,y,x+width,y+height),radius=style.get('borderRadius',12),fill='#F4F4F5' if node.get('disabled') else '#FFFFFF',outline=style.get('borderColor','#E5E5E7'),width=1)
            value=node.get('value') or node.get('placeholder','')
            face=font(style.get('fontSize',14)*scale)
            while value and face.getlength(value)>width-32: value=value[1:]
            draw.text((x+16,y+12),value,font=face,fill='#737373' if not node.get('value') else '#1A1A1A')
        return height
    if kind in ('ActivityIndicator','Feather'):
        if draw:
            if kind=='ActivityIndicator': draw.arc((x,y,x+18,y+18),30,320,fill='#737373',width=2)
            else: draw.rectangle((x+2,y+2,x+20,y+20),outline='#737373',width=2)
        return 24
    left=style.get('paddingLeft',style.get('paddingHorizontal',style.get('padding',0)))
    right=style.get('paddingRight',style.get('paddingHorizontal',style.get('padding',0)))
    top=style.get('paddingTop',style.get('paddingVertical',style.get('padding',0)))
    bottom=style.get('paddingBottom',style.get('paddingVertical',style.get('padding',0)))
    children=node.get('children',[]); gap=style.get('gap',0)
    inner=max(1,width-left-right); cursor=y+top; placements=[]
    if style.get('flexDirection')=='row':
        icons=sum(c.get('type') in ('ActivityIndicator','Feather') for c in children if isinstance(c,dict))
        available=max(1,inner-icons*24-max(0,len(children)-1)*gap); pos=x+left; heights=[]
        for child in children:
            child_width=24 if isinstance(child,dict) and child.get('type') in ('ActivityIndicator','Feather') else available
            height=layout(child,pos,cursor,child_width,scale)
            placements.append((child,pos,cursor,child_width)); heights.append(height);pos+=child_width+gap
        cursor+=max(heights,default=0)
    else:
        for i,child in enumerate(children):
            if i:cursor+=gap
            height=layout(child,x+left,cursor,inner,scale)
            placements.append((child,x+left,cursor,inner));cursor+=height
    height=max(style.get('minHeight',0),cursor-y+bottom)
    if draw:
        fill=style.get('backgroundColor')
        if fill and fill!='transparent':draw.rounded_rectangle((x,y,x+width,y+height),radius=style.get('borderRadius',0),fill=fill)
        for child,cx,cy,cw in placements:layout(child,cx,cy,cw,scale,draw)
        if style.get('borderBottomWidth'):draw.line((x,y+height,x+width,y+height),fill=style.get('borderBottomColor','#E5E5E7'))
    return height

results=[]
for file in sorted(OUT.glob('*.json')):
    data=json.loads(file.read_text(encoding='utf-8'))
    if 'trees' not in data:continue
    spec=data['scenario']; width,height=spec['width'],spec['height']; gap=28; margin=24; header=110
    image=Image.new('RGB',(width*2+gap+margin*2,height+header+margin),'#F4F4F5');draw=ImageDraw.Draw(image)
    draw.text((margin,12),spec['title'],font=font(19,True),fill='#1A1A1A')
    draw.text((margin,43),'소스 기반 합성 레이아웃 이미지 · 실제 계정/기기/브라우저 캡처 아님',font=font(13),fill='#4A4A4A')
    draw.text((margin,65),'Android 텍스트·IME·스크롤·접근성의 실제 동작은 별도 실기기 검증이 필요합니다.',font=font(12),fill='#737373')
    for index,key in enumerate(('before','after')):
        x=margin+index*(width+gap)
        draw.text((x,85),'수정 전 · 합성' if index==0 else '수정 후 · 합성',font=font(15,True),fill='#1A1A1A')
        panel=Image.new('RGB',(width,height),'#FBFBFB'); pd=ImageDraw.Draw(panel)
        pd.text((16,6),'VERORY · 합성',font=font(12),fill='#1A1A1A')
        content_height=height-58-(216 if spec['keyboard'] else 0)
        content=Image.new('RGB',(width,max(content_height,1)),'#FBFBFB'); cd=ImageDraw.Draw(content)
        natural=layout(data['trees'][key],0,0,width,spec['fontScale'],cd)
        if natural>content_height:
            cd.rectangle((width-6,4,width-3,min(content_height-4,max(20,content_height*content_height/natural))),fill='#B0B0B4')
        panel.paste(content,(0,28))
        if spec['keyboard']:
            ky=height-246;pd.rectangle((0,ky,width,ky+216),fill='#DDDDE1')
            pd.text((14,ky+15),'합성 키보드 영역',font=font(13,True),fill='#4A4A4A')
            for row,keys in enumerate(('Q W E R T Y U I O P','A S D F G H J K L','Z X C V B N M')):
                pd.text((14,ky+50+row*43),keys,font=font(15),fill='#4A4A4A')
        pd.rounded_rectangle((width/2-44,height-16,width/2+44,height-12),radius=2,fill='#1A1A1A')
        image.paste(panel,(x,header));draw.rectangle((x,header,x+width-1,header+height-1),outline='#D0D0D2')
        results.append({'case':spec['id'],'variant':key,'naturalContentHeight':round(natural,2),'visibleHeight':content_height,'scrollRequired':natural>content_height})
    target=file.with_suffix('.png');image.save(target)
(OUT/'synthetic-image-summary.json').write_text(json.dumps({'synthetic':True,'method':'Pillow approximate diagrams from actual inert React component trees; not screenshots or proof of native layout','cases':results},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'result':'synthetic diagrams created','images':len(results)//2}))
