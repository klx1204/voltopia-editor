# 生成游戏道具表（编号来自英文版 ROM 背包实测枚举，中文名来自 52poke 数据集）
import json,re,unicodedata
root="/Users/klx1204/Downloads/voltopia-editor"
wiki=json.load(open(f"{root}/src/data/zh/items-wiki.json"))
def norm(s):
    s=unicodedata.normalize("NFKD",s).lower()
    s=s.replace("é","e").replace("’","'").replace("'","")
    return re.sub(r"[^a-z0-9]","",s)
wen={}
for w in wiki:
    wen.setdefault(norm(w["en"]),w)
# 别名
alias={"pokeball":"Poké Ball","safariball":"Safari Ball"}
def res(en):
    k=norm(en)
    w=wen.get(k)
    if not w and k in alias: w=wen.get(norm(alias[k]))
    if not w:
        # try contains
        cand=[x for kk,x in wen.items() if kk.startswith(k) or k.startswith(kk)]
        if len(cand)==1: w=cand[0]
    if not w: print("  !! no wiki match:",en)
    return w
m={}
def add(ids,names,pocket):
    for i,n in zip(ids,names):
        w=res(n)
        m[i]={"id":i,"en":w["en"] if w else n,"zh":w["zh"] if w else n,"pocket":pocket}
add(range(1,44),["Potion","Super Potion","Hyper Potion","Max Potion","Full Restore","Revive","Max Revive","Sacred Ash","Fresh Water","Soda Pop","Lemonade","Moomoo Milk","Berry Juice","Antidote","Paralyze Heal","Burn Heal","Ice Heal","Awakening","Full Heal","Ether","Max Ether","Elixir","Max Elixir","Rare Candy","Exp. Candy XS","Exp. Candy S","Exp. Candy M","Exp. Candy L","Exp. Candy XL","HP Up","Protein","Iron","Calcium","Zinc","Carbos","Health Candy","Mighty Candy","Tough Candy","Smart Candy","Courage Candy","Quick Candy","PP Up","PP Max"],"回复")
# 注意：36-41 为 Voltopia 的六种糖果（Health/Mighty/Tough/Smart/Courage/Quick Candy），官方列表可能没有
add(range(64,91),["Love Ball","Poké Ball","Great Ball","Ultra Ball","Master Ball","Premier Ball","Heal Ball","Net Ball","Nest Ball","Dive Ball","Dusk Ball","Timer Ball","Quick Ball","Repeat Ball","Luxury Ball","Fast Ball","Friend Ball","Lure Ball","Level Ball","Heavy Ball","Moon Ball","Dream Ball","Sport Ball","Safari Ball","Beast Ball","Cherish Ball"],"精灵球")
add(range(91,100),["Guard Spec.","Dire Hit","X Attack","X Defense","X Speed","X Accuracy","X Sp. Atk","X Sp. Def","Poké Doll"],"战斗")
# 36-41 特殊名称修正（如数据集缺失）
custom={36:("Health Candy","健康糖"),37:("Mighty Candy","力量糖"),38:("Tough Candy","耐力糖"),39:("Smart Candy","智慧糖"),40:("Courage Candy","勇气糖"),41:("Quick Candy","速度糖")}
berries=["Cheri Berry","Chesto Berry","Pecha Berry","Rawst Berry","Aspear Berry","Leppa Berry","Oran Berry","Persim Berry","Lum Berry","Sitrus Berry","Figy Berry","Wiki Berry","Mago Berry","Aguav Berry","Iapapa Berry","Razz Berry","Bluk Berry","Nanab Berry","Wepear Berry","Pinap Berry","Pomeg Berry","Kelpsy Berry","Qualot Berry","Hondew Berry","Grepa Berry","Tamato Berry","Cornn Berry","Magost Berry","Rabuta Berry","Nomel Berry","Spelon Berry","Pamtre Berry","Watmel Berry","Durin Berry","Belue Berry","Occa Berry","Passho Berry","Wacan Berry","Rindo Berry","Yache Berry","Chople Berry","Kebia Berry","Shuca Berry","Coba Berry","Payapa Berry","Tanga Berry","Charti Berry","Kasib Berry","Haban Berry","Colbur Berry","Babiri Berry","Chilan Berry","Roseli Berry","Liechi Berry","Ganlon Berry","Salac Berry","Petaya Berry","Apicot Berry","Lansat Berry","Starf Berry"]
add(range(100,160),berries,"树果")
tab4={167:"Lure",168:"Super Lure",169:"Max Lure",170:"Sun Stone",171:"Moon Stone",172:"Fire Stone",173:"Thunder Stone",174:"Water Stone",175:"Leaf Stone",176:"Shiny Stone",177:"Dusk Stone",178:"Dawn Stone",179:"Oval Stone",180:"Ice Stone",181:"Honey",182:"Bright Powder",183:"White Herb",184:"Macho Brace",185:"Quick Claw",186:"Soothe Bell",187:"Mental Herb",188:"Choice Band",189:"King's Rock",190:"Silver Powder",191:"Amulet Coin",192:"Cleanse Tag",193:"Soul Dew",194:"Deep Sea Tooth",195:"Deep Sea Scale",196:"Smoke Ball",197:"Everstone",198:"Focus Band",199:"Lucky Egg",200:"Scope Lens",201:"Metal Coat",202:"Leftovers",203:"Dragon Scale",204:"Light Ball",205:"Soft Sand",206:"Hard Stone",207:"Miracle Seed",208:"Black Glasses",209:"Black Belt",210:"Magnet",211:"Mystic Water",212:"Sharp Beak",213:"Poison Barb",214:"Never-Melt Ice",215:"Spell Tag",216:"Twisted Spoon",217:"Charcoal",218:"Dragon Fang",219:"Silk Scarf",220:"Shell Bell",221:"Wide Lens",222:"Muscle Band",223:"Wise Glasses",224:"Expert Belt",225:"Choice Scarf",226:"Choice Specs",227:"Fairy Feather",228:"Syrupy Apple",229:"Helix Fossil",230:"Dome Fossil",231:"Old Amber",232:"Root Fossil",233:"Claw Fossil",234:"Skull Fossil",235:"Armor Fossil",236:"Cover Fossil",237:"Plume Fossil",238:"Jaw Fossil",239:"Sail Fossil",240:"Fossilized Bird",241:"Fossilized Fish",242:"Fossilized Drake",243:"Fossilized Dino",244:"Galarica Cuff",245:"Galarica Wreath",246:"Upgrade",247:"Lucky Punch",248:"Metal Powder",249:"Thick Club",250:"Leek",251:"Light Clay",252:"Life Orb",253:"Power Herb",254:"Toxic Orb",255:"Flame Orb"}
for i,n in tab4.items(): add([i],[n],"道具")
tab5=["Quick Powder","Focus Sash","Zoom Lens","Metronome","Iron Ball","Lagging Tail","Black Sludge","Icy Rock","Smooth Rock","Heat Rock","Damp Rock","Grip Claw","Sticky Barb","Power Bracer","Power Belt","Power Lens","Power Band","Power Anklet","Power Weight","Shed Shell","Big Root","Terrain Extender","Protector","Electirizer","Magmarizer","Dubious Disc","Razor Claw","Razor Fang","Prism Scale","Black Augurite","Peat Block","Malicious Armor","Auspicious Armor","Leader's Crest","Gimmighoul Coin","Metal Alloy","Eviolite","Float Stone","Rocky Helmet","Air Balloon","Red Card","Ring Target","Binding Band","Absorb Bulb","Cell Battery","Eject Button"]
add(range(256,256+len(tab5)),tab5,"道具")

add(range(320,336),["Weakness Policy","Assault Vest","Luminous Moss","Snowball","Safety Goggles","Adrenaline Orb","Red Orb","Blue Orb","Adamant Orb","Lustrous Orb","Griseous Orb","Adamant Crystal","Lustrous Globe","Griseous Core","Rusted Sword","Rusted Shield"],"道具")
add(range(374,421),["Cornerstone Mask","Wellspring Mask","Hearthflame Mask","Protective Pads","Electric Seed","Psychic Seed","Misty Seed","Grassy Seed","Sweet Apple","Tart Apple","Throat Spray","Eject Pack","Heavy-Duty Boots","Blunder Policy","Room Service","Utility Umbrella","Booster Energy","Ability Shield","Clear Amulet","Punching Glove","Covert Cloak","Loaded Dice","Linking Cord","Reaper Cloth","Sachet","Whipped Dream","Cracked Pot","Chipped Pot","Strawberry Sweet","Love Sweet","Berry Sweet","Clover Sweet","Flower Sweet","Star Sweet","Ribbon Sweet","Unremarkable Teacup","Masterpiece Teacup","Red Nectar","Yellow Nectar","Pink Nectar","Purple Nectar","Bottle Cap","Gold Bottle Cap","Ability Capsule","Ability Patch","Destiny Knot","Mirror Herb"],"道具")
for i,(en,zh) in custom.items():
    if i in m: m[i]["en"]=en; m[i]["zh"]=zh
out=sorted(m.values(),key=lambda x:x["id"])
json.dump(out,open(f"{root}/src/data/game/items.json","w"),ensure_ascii=False,indent=0)
print("items",len(out),"unknown matched:",[x["id"] for x in out if x["zh"]==x["en"]])
for i in (1,2,3,14,15,36,65,66,99,106,167,185,190,204,206,207,255,301,320,335,374,378,420):
    x=next((y for y in out if y["id"]==i),None); print(i,x["zh"] if x else None,"/",x["en"] if x else None)
