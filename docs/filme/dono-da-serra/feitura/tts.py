import sherpa_onnx as s, soundfile as sf, sys, glob, time
T4=4
def piper(name):
    d=f"m/vits-piper-pt_BR-{name}"; on=glob.glob(d+"/*.onnx")[0]
    return s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(vits=s.OfflineTtsVitsModelConfig(model=on,lexicon="",tokens=d+"/tokens.txt",data_dir=d+"/espeak-ng-data"),num_threads=T4)))
def kokoro():
    d="m/kokoro-multi-lang-v1_0"
    return s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(kokoro=s.OfflineTtsKokoroModelConfig(model=d+"/model.onnx",voices=d+"/voices.bin",tokens=d+"/tokens.txt",data_dir=d+"/espeak-ng-data",dict_dir=d+"/dict",lexicon="",lang="pt-br"),num_threads=T4)))
def superton():
    d="m/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/"
    return s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=d+"duration_predictor.int8.onnx",text_encoder=d+"text_encoder.int8.onnx",vector_estimator=d+"vector_estimator.int8.onnx",vocoder=d+"vocoder.int8.onnx",tts_json=d+"tts.json",unicode_indexer=d+"unicode_indexer.bin",voice_style=d+"voice.bin"),num_threads=T4)))
def say(t,text,sid=0,speed=1.0,steps=16):
    g=s.GenerationConfig(); g.sid=sid; g.speed=speed; g.num_steps=steps; g.extra={"lang":"pt"}; g.silence_scale=0.3
    a=t.generate(text,g); return a.samples,a.sample_rate
