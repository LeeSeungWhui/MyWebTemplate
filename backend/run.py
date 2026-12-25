"""
파일명: backend/run.py
작성자: LSH
갱신일: 2026-12-25
설명: 로컬 실행 진입점. config.ini의 [SERVER] 설정으로 uvicorn을 기동
"""

import uvicorn

from lib.Config import getConfig


def loadConfig():
    """설명: 실행 전에 config.ini를 읽음. 프로젝트 주소 참조까지 치환된 설정이다. 갱신일: 2026-12-25"""
    return getConfig()


if __name__ == "__main__":
    config = loadConfig()
    serverConfig = config["SERVER"]

    uvicorn.run(
        "server:app",
        host="127.0.0.1",
        port=serverConfig.getint("port", 4001),
        proxy_headers=False,
        access_log=False,
        reload=True,
    )
