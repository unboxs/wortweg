import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useStore } from './store'
import { initVoices } from './lib/tts'
import { useAutoSync } from './hooks/useAutoSync'
import { normalizeTheme, resolveDark } from './lib/theme-mode'
import { recordAppOpen } from './lib/open-days'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Lists from './pages/Lists'
import ListDetail from './pages/ListDetail'
import NewHeadlist from './pages/NewHeadlist'
import Distill from './pages/Distill'
import Study from './pages/Study'
import WriteList from './pages/WriteList'
import Progress from './pages/Progress'
import Settings from './pages/Settings'
import ScenePlayer from './pages/ScenePlayer'
import CoursePlayer from './pages/CoursePlayer'
import CourseSession from './pages/CourseSession'
import VerbQuest from './pages/VerbQuest'
import { ensureWordBank } from './data/bank'

function ScrollToTop() {
  const { pathname } = useLocation()
  // window.scrollTo 在新 Chromium 返回 Promise，不能作为 effect 返回值
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  const theme = useStore((s) => s.settings.theme)
  const setSettings = useStore((s) => s.setSettings)
  // 打开 App 即记录今天（包括直接进入学习/课程等无侧栏页面）
  useState(() => recordAppOpen())
  useAutoSync()
  useEffect(() => {
    void ensureWordBank().catch(() => {
      /* 词库错误在背单词页展示 */
    })
  }, [])

  useEffect(() => {
    // COM-31: 迁移无效/缺失主题 → dark（已存 dark/light 保持）
    const normalized = normalizeTheme(theme)
    if (normalized !== theme) setSettings({ theme: normalized })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null
    const apply = () => {
      const dark = resolveDark(normalizeTheme(theme), mq ? mq.matches : true)
      document.documentElement.classList.toggle('dark', dark)
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#09090b' : '#ffffff')
      document
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        ?.setAttribute('content', dark ? 'black-translucent' : 'default')
    }
    apply()
    if (!mq || normalizeTheme(theme) !== 'auto') return
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    initVoices()
  }, [])

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* 常规页面：带侧栏布局 */}
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="lists" element={<Lists />} />
          <Route path="lists/:id" element={<ListDetail />} />
          <Route path="new" element={<NewHeadlist />} />
          <Route path="progress" element={<Progress />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
        {/* 蒸馏模式：沉浸全屏，无导航 */}
        <Route path="distill/:id" element={<Distill />} />
        {/* 学习模式：冷却期的沉浸温习/探索，无导航 */}
        <Route path="study" element={<Study />} />
        {/* 变位大冒险：沉浸全屏闯关 */}
        <Route path="quest" element={<VerbQuest />} />
        {/* 生活场景：对话课，沉浸全屏 */}
        <Route path="scene/:id" element={<ScenePlayer />} />
        {/* A1 课程路径：单元 / 复习 / 错题 */}
        <Route path="course/review" element={<CourseSession mode="review" />} />
        <Route path="course/errors" element={<CourseSession mode="errors" />} />
        <Route path="course/:unitId" element={<CoursePlayer />} />
        {/* 抄写：新建列表后、冷却开始前 */}
        <Route path="write/:id" element={<WriteList />} />
      </Routes>
    </BrowserRouter>
  )
}
