"""Reproduce the post-run C1 decision. Run from the project root with Python + NumPy.
The input ZIP archives remain unchanged. The ceiling is internal to the report.
"""
import json
import sys
import math
import random
from pathlib import Path
from zipfile import ZipFile
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.review_evaluation import domain_rows, totals, partition_report
from scripts.pilot_audit import spot_check, feedback_loop

def read(split, name):
    suffix = '' if split=='calib' else '_gt_goc'
    with ZipFile(ROOT/'results'/f'stage5_session4_{split}{suffix}_results.zip') as z:
        return json.loads(z.read(name+'.json'))

def action(lo, hi, ceiling):
    if lo is None or hi is None: return 'review_more'
    if hi <= ceiling: return 'keep'
    if lo > ceiling: return 'tighten_and_reaudit'
    return 'review_more'

def run():
    c=read('calib','calibration_summary_platt')
    p=read('pilot','pilot_final_report')
    b=p['domains']['bdd100k']
    base=c['baseline_no_review']
    reference=100*base['total_errors']/base['total_gt']
    ceiling=math.floor(reference*10)/10
    assert ceiling==44.4
    tau=c['locked_operating_point']['tau_risk_star_policy_c']
    assert p['tau_bdd_star']==tau and c['risk_model']==p['risk_model']
    assert p['calibration_annotations_sha256']==c['annotations_sha256']
    assert c['prediction_provenance']==p['prediction_provenance']
    rows,_=domain_rows(read('pilot','pilot_cache'),'bdd100k',c['platt_T_star'],c['platt_b_star'],c['risk_model'])
    def accepted(t):return [r for r in rows if r[1]['C_platt_5flags']<t]
    pop=accepted(tau)
    metrics=partition_report(len(rows),pop,totals(rows))
    assert all(b[k]==v for k,v in metrics.items())
    check,_=spot_check(pop,.05,random.Random(42))
    for field,value in check.items():
        if isinstance(value,float):
            assert math.isclose(value,b['spot_check_5pct'][field])
        else:
            assert value==b['spot_check_5pct'][field]
    decision=action(check['ci95_lower_errors_per_100_gt'],check['ci95_upper_errors_per_100_gt'],ceiling)
    replay=feedback_loop(rows,tau,check,ceiling,.85,.05,43)
    assert replay['status']=='within_ceiling' and decision=='keep'
    # Simple random sample of images. Linearized ratio CI with finite-population correction.
    n=check['audit_imgs']
    rng=np.random.default_rng(42)
    g=np.array([r[2]['n_gt'] for r in pop],dtype=float)
    e=np.array([r[2]['total'] for r in pop],dtype=float)
    trials=10000
    ix=np.array([rng.choice(len(pop),n,replace=False) for _ in range(trials)])
    G,E=g[ix],e[ix]
    r=E.sum(axis=1)/G.sum(axis=1)
    hw=1.96*math.sqrt((1-n/len(pop))/n)*(E-r[:,None]*G).std(axis=1,ddof=1)/G.mean(axis=1)
    current=100*e.sum()/g.sum()
    scenarios=[]
    # Adding a constant times GT to each image shifts both CI endpoints by that constant.
    for rate in (current,ceiling,ceiling+2,ceiling+3,ceiling+5):
        point=100*r+rate-current
        above=(point-100*hw>ceiling)
        below=(point+100*hw<=ceiling)
        scenarios.append(dict(errors_per_100_gt=rate,upper_trigger_pct=round(100*(~below).mean(),2),
           point_trigger_pct=round(100*(point>ceiling).mean(),2),lower_trigger_pct=round(100*above.mean(),2),
           keep_pct=round(100*below.mean(),2),review_more_pct=round(100*(~above & ~below).mean(),2)))
    return dict(scope='Stage 5 session 4 / BDD100K / internal retrospective decision',
        external_approval_claimed=False,calib_reference=reference,ceiling_errors_per_100_gt=ceiling,
        source_zip_ceiling=p['bdd_feedback_simulation']['approved_ceiling_errors_per_100_gt'],
        rule='Keep if upper <= ceiling. Tighten and audit again if lower > ceiling. Otherwise extend the sample.',
        tau=tau,decision=decision,sample=check,auto_population=current,
        original_upper_rule_replay=dict(status=replay['status'],final_tau=replay['final_tau']),
        hypothetical_one_step=dict(tau=tau*.85,**partition_report(len(rows),accepted(tau*.85),totals(rows))),
        trials=trials,seed=42,unit='image',shift='constant errors per GT within image',scenarios=scenarios)
if __name__=='__main__':
    result=run()
    out=ROOT/'docs'/'M29_C1_Stage5.json'
    out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(out)
    print(result)
