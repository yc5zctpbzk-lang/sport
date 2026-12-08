from xml.sax.saxutils import escape as E
import zipfile
Z2=[0.63,0.66]  # % FTP, zone 2
cues=['Cadence 85 a 95, buste relache','Respire par le ventre, epaules basses','Genoux dans l axe des pieds','Pedale rond, sans a-coups','Reste assis, mains legeres','Tu dois pouvoir parler']
def warm():
    return ['<Warmup Duration="240" PowerLow="0.45" PowerHigh="0.55" Cadence="85"><textevent timeoffset="5" message="Echauffement : resistance minimale, le genou se reveille"/></Warmup>',
            '<Warmup Duration="120" PowerLow="0.55" PowerHigh="0.62" Cadence="88"><textevent timeoffset="5" message="Monte doucement, tu parles encore facilement"/></Warmup>']
def z2(n,start=0):
    out=[]
    for i in range(n):
        p=Z2[(i+start)%2]
        out.append(f'<SteadyState Duration="300" Power="{p}" Cadence="90"><textevent timeoffset="5" message="Zone 2 bloc {i+1}/{n} : {cues[(i+start)%len(cues)]}"/></SteadyState>')
    return out
def tempo(n):
    return [f'<IntervalsT Repeat="{n}" OnDuration="180" OffDuration="120" OnPower="0.80" OffPower="0.55" Cadence="88" CadenceResting="85"><textevent timeoffset="5" message="Tempo : un cran de plus, toujours assis, phrases courtes"/></IntervalsT>']
def cool(d=180):
    return [f'<Cooldown Duration="{d}" PowerLow="0.55" PowerHigh="0.40" Cadence="85"><textevent timeoffset="5" message="Retour au calme. Bois, puis etire mollets et ischios"/></Cooldown>']
W=[
 ('Sport_V1_Decouverte_25min','Sport V1 - Decouverte 25 min','Semaines 1 et 2. Echauffement 6 min, 3 blocs de 5 min en zone 2, retour au calme 3 min. Cadence 85-95, toujours assis, resistance legere.',warm()+z2(3)+cool()),
 ('Sport_V2_Endurance_30min','Sport V2 - Endurance 30 min','Semaines 3 et 4. Echauffement 6 min, 4 blocs de 5 min en zone 2 (63 et 66 % de FTP en alternance), retour au calme.',warm()+z2(4)+cool(240)),
 ('Sport_V3_Tempo_35min','Sport V3 - Endurance et tempo 35 min','Semaine 5. 3 blocs zone 2 puis 2 x (3 min tempo a 80 % + 2 min faciles). Les blocs tempo seulement si tu as pris un petit encas.',warm()+z2(3)+tempo(2)+cool(240)),
 ('Sport_V4_Tempo_40min','Sport V4 - Endurance et tempo 40 min','Semaine 6. 3 blocs zone 2 puis 3 x (3 min tempo a 80 % + 2 min faciles).',warm()+z2(3)+tempo(3)+cool(240)),
 ('Sport_V5_Complete_45min','Sport V5 - Seance complete 45 min','Semaines 7 et 8, et cycle 2. 4 blocs zone 2 puis 3 x (3 min tempo + 2 min faciles). 45 min maximum, compatible avec un matin de semaine.',warm()+z2(4)+tempo(3)+cool(240)),
 ('Sport_V6_Sortie_longue_50min','Sport V6 - Sortie longue 50 min','Le samedi, a partir de la semaine 5. 40 min de zone 2 continue, en alternant 63 et 66 % toutes les 5 min. Pas de tempo. 50 min au total.',warm()+z2(8)+cool(240)),
 ('Sport_R_Recuperation_25min','Sport R - Recuperation 25 min','Le jour ou le genou est sensible, ou apres une mauvaise nuit. Tres facile, a 50-55 % de FTP. Cadence 85-90.',['<Warmup Duration="240" PowerLow="0.40" PowerHigh="0.50" Cadence="85"/>','<SteadyState Duration="900" Power="0.53" Cadence="88"><textevent timeoffset="5" message="Tres facile : tu pourrais chanter"/></SteadyState>','<Cooldown Duration="360" PowerLow="0.50" PowerHigh="0.40" Cadence="85"/>']),
]
import re
for fn,name,desc,blocks in W:
    xml='<workout_file>\n  <author>Sport</author>\n  <name>'+E(name)+'</name>\n  <description>'+E(desc)+'</description>\n  <sportType>bike</sportType>\n  <tags><tag name="Zone 2"/><tag name="Sport"/></tags>\n  <workout>\n    '+'\n    '.join(blocks)+'\n  </workout>\n</workout_file>\n'
    open(fn+'.zwo','w',encoding='utf-8').write(xml)
    # durée
    d=0
    for b in blocks:
        m=re.search(r'Repeat="(\d+)" OnDuration="(\d+)" OffDuration="(\d+)"',b)
        if m:d+=int(m[1])*(int(m[2])+int(m[3]))
        else:d+=int(re.search(r'Duration="(\d+)"',b)[1])
    print(fn,d/60,'min')
with zipfile.ZipFile('Seances_MyWhoosh_Sport.zip','w',zipfile.ZIP_DEFLATED) as z:
    for fn,*_ in W:z.write(fn+'.zwo')
