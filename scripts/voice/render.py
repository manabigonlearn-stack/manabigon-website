"""Render a shard using the two source recordings matched to the owner's screen recording."""
import argparse
import itertools
import unicodedata
import jaconv
from transformers import HubertForCTC
from huggingface_hub import hf_hub_download
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

import numpy as np
import torch
from pocket_tts import TTSModel

repo = Path(__file__).resolve().parents[2]
voice_id = 'manabigon-n5-bab5'

def approved_reference():
    pieces = []
    for number in (27, 131):
        path = repo / f'assets/jlpt/audio/study/n4-{(number + 9) // 10:03}.json'
        row = json.loads(path.read_text())['cards'][str(number)]
        clip = base64.b64decode(row['sentenceAudio'])
        pieces.append(subprocess.check_output(['ffmpeg','-v','error','-i','pipe:0','-ar','24000','-ac','1','-f','f32le','-'], input=clip))
    return torch.from_numpy(np.frombuffer((bytes(4800 * 4)).join(pieces), dtype=np.float32).copy()).unsqueeze(0)

def phones(kana):
    kana = jaconv.kata2hira(unicodedata.normalize('NFKC',kana))
    kana = ''.join(c for c in kana if 'ぁ' <= c <= 'ゖ' or c == 'ー')
    result=[]
    for v in jaconv.hiragana2julius(kana).split():
        if v.endswith(':'):result.extend([v[:-1]]*2)
        else:result.append({'q':'cl','wo':'o'}.get(v,v))
    return normal(result)

def normal(tokens):
    return (' '+' '.join(tokens)+' ').replace(' t o y u u ',' t o i u ').replace(' e i ',' e e ').replace(' o u ',' o o ')

def recognize(checker,labels,clip):
    samples = np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i','pipe:0','-ar','16000','-ac','1','-f','f32le','-'],input=clip),np.float32)
    with torch.no_grad():ids=checker(torch.from_numpy(np.pad(samples,(3200,3200)))[None,:]).logits[0].argmax(-1).tolist()
    tokens=[labels[i] for i,_ in itertools.groupby(ids) if i]
    return normal([p.lower() if p in ('I','U') else p for p in tokens if p not in ('sil','pau','PAD','SOS','EOS')])

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--shard',type=int,required=True)
    parser.add_argument('--shards',type=int,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--config',type=Path)
    parser.add_argument('--threads',type=int,default=3)
    args = parser.parse_args()
    if not 0 <= args.shard < args.shards: parser.error('Invalid shard')
    args.output.mkdir(parents=True,exist_ok=True)
    torch.set_num_threads(args.threads)
    torch.set_num_interop_threads(1)
    config = args.config or repo/'scripts/voice/japanese.yaml'
    model = TTSModel.load_model(config=config,temp=.3)
    voice = model.get_state_for_audio_prompt(approved_reference())
    model_id='prj-beatrice/japanese-hubert-base-phoneme-ctc-v4'
    rev='f5fe07043bcb0b77a86faf72ac6d8fc1ae558f99'
    checker=HubertForCTC.from_pretrained(model_id,revision=rev).eval()
    labels={v:k for k,v in json.loads(Path(hf_hub_download(model_id,'vocab.json',revision=rev)).read_text()).items()}
    jobs=json.loads((repo/'remaining.json').read_text())
    for i in range(args.shard,len(jobs),args.shards):
        identity,text,kana = jobs[i]
        filename = args.output / f'{i:05}.json'
        if filename.exists():continue
        kind = identity.rsplit('-',1)[1]
        variants=[kana,kana.replace('には','にわ').replace('では','でわ')]
        expected={phones(v) for v in variants}
        for attempt in range(4):
            spoken=variants[attempt%2]
            torch.manual_seed(53917 + i + attempt*8192)
            with torch.no_grad():
                wave = model.generate_audio(voice,spoken.rstrip('。')+'。').float().numpy()
            if not np.isfinite(wave).all() or wave.size < 2400 or np.max(np.abs(wave)) < .005:
                raise ValueError('Invalid output for '+identity)
            clip = subprocess.check_output(['ffmpeg','-v','error','-f','f32le','-ar','24000','-ac','1','-i','pipe:0','-af','highpass=f=45,loudnorm=I=-19:TP=-1.5:LRA=7','-ar','24000','-b:a','48k','-f','mp3','-'],input=wave.tobytes())
            if recognize(checker,labels,clip) in expected:break
        else:
            print('Needs review:',identity,flush=True)
            continue
        item = {'voice':voice_id,'kind':kind,kind:text,'sha256':hashlib.sha256(clip).hexdigest(),'audio':base64.b64encode(clip).decode()}
        if kind == 'vocabulary':item['vocabularyReading'] = kana
        with tempfile.NamedTemporaryFile(mode='w',dir=args.output,delete=False) as out:
            json.dump(item,out,ensure_ascii=False,separators=(',',':'))
        Path(out.name).replace(filename)
        if i % (args.shards * 25) == args.shard: print(identity,flush=True)

if __name__ == '__main__':main()
