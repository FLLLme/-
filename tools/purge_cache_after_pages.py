#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
purge_cache_after_pages.py — 等 GitHub Pages 部署完成后清空 Cloudflare 边缘缓存

为什么需要
----------
Cloudflare 的 Cache Rule（README「三·八」）把 HTML / JSON / XML 在边缘缓存 2 小时。
发版后如果只清缓存、不等部署完成，旧页面会被重新写回边缘缓存；
所以先轮询 GitHub Actions API，确认本次 commit 的 "pages build and deployment"
运行已成功结束，再调用 Cloudflare purge_cache。

用法
----
    python tools/purge_cache_after_pages.py <commit-sha>   # 等部署完成后清缓存
    python tools/purge_cache_after_pages.py --no-wait      # 立即清（手动触发时用）

环境变量
--------
    GITHUB_REPOSITORY       owner/repo（Actions 自动提供）
    GH_TOKEN                读取 Actions 运行状态用（github.token 即可）
    CF_PURGE_TOKEN          只有 Cache Purge 权限的 Cloudflare API Token
    CF_ZONE_ID              flllme.xyz 的 zone id
    WAIT_TIMEOUT            最长等待秒数，默认 180
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

PAGES_WORKFLOW_NAME = "pages build and deployment"


def http_json(url, method="GET", data=None, headers=None, timeout=20):
    req = urllib.request.Request(url, method=method, data=data, headers=headers or {})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8")
        return resp.status, (json.loads(body) if body.strip() else {})


def find_pages_run(sha, repo, token):
    """返回该 commit 对应的最新一次 Pages 部署运行；没有则返回 None。"""
    url = f"https://api.github.com/repos/{repo}/actions/runs?head_sha={sha}&per_page=50"
    _, data = http_json(url, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "blog-purge-cache",
    })
    runs = [r for r in data.get("workflow_runs", []) if r.get("name") == PAGES_WORKFLOW_NAME]
    if not runs:
        return None
    runs.sort(key=lambda r: r.get("created_at", ""))
    return runs[-1]


def wait_for_pages(sha):
    """轮询到 Pages 部署结束。成功则返回 True；失败/超时也返回 False（调用方仍会清一次缓存）。"""
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    timeout = int(os.environ.get("WAIT_TIMEOUT", "180"))
    if not repo or not token:
        print("[purge] 缺少 GITHUB_REPOSITORY / GH_TOKEN，跳过等待直接清缓存")
        return True

    deadline = time.time() + timeout
    last = None
    while time.time() < deadline:
        try:
            run = find_pages_run(sha, repo, token)
        except Exception as exc:  # 网络抖动：稍后重试
            print(f"[purge] 查询 Actions 运行状态失败：{exc}")
            run = None
        if run:
            state = f"{run.get('status')}/{run.get('conclusion')}"
            if state != last:
                print(f"[purge] Pages 部署 {sha[:7]}：{state}")
                last = state
            if run.get("status") == "completed":
                if run.get("conclusion") == "success":
                    time.sleep(3)   # 给边缘一点点收尾时间
                    return True
                print(f"[purge] 警告：Pages 部署结论为 {run.get('conclusion')}，仍将清一次缓存")
                return False
        time.sleep(5)

    print(f"[purge] 警告：等待 Pages 部署超时（{timeout}s），仍将清一次缓存")
    return False


def purge():
    token = os.environ.get("CF_PURGE_TOKEN", "")
    zone = os.environ.get("CF_ZONE_ID", "")
    if not token or not zone:
        print("[purge] CLOUDFLARE_PURGE_TOKEN 未设置，跳过缓存清理")
        return 0

    url = f"https://api.cloudflare.com/client/v4/zones/{zone}/purge_cache"
    try:
        status, data = http_json(
            url, method="POST",
            data=json.dumps({"purge_everything": True}).encode("utf-8"),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        )
    except urllib.error.HTTPError as exc:
        print(f"[purge] Cloudflare purge 失败：HTTP {exc.code} "
              f"{exc.read().decode('utf-8', 'replace')[:300]}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"[purge] Cloudflare purge 请求失败：{exc}", file=sys.stderr)
        return 1

    print(f"[purge] Cloudflare purge HTTP {status} success={data.get('success')}")
    return 0 if data.get("success") else 1


def main():
    ap = argparse.ArgumentParser(description="等 Pages 部署完成后清空 Cloudflare 边缘缓存")
    ap.add_argument("sha", nargs="?", default="", help="本次部署的 commit sha（默认取 GITHUB_SHA）")
    ap.add_argument("--no-wait", action="store_true", help="不等待部署，立即清缓存")
    args = ap.parse_args()

    if not args.no_wait:
        sha = args.sha or os.environ.get("GITHUB_SHA", "")
        if not sha:
            print("[purge] 未提供 commit sha，跳过等待")
        else:
            wait_for_pages(sha)
    return purge()


if __name__ == "__main__":
    raise SystemExit(main())
