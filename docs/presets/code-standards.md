# 代码规范

## 通用原则
- 遵循 KISS 原则（Keep It Simple, Stupid）
- 函数单一职责，每个函数不超过 50 行
- 变量命名使用驼峰命名法（camelCase）
- 常量使用全大写蛇形命名法（UPPER_SNAKE_CASE）

## TypeScript/JavaScript
- 优先使用 `const`，需要重新赋值时使用 `let`，禁止使用 `var`
- 使用箭头函数处理回调
- 使用 `async/await` 而非 Promise 链
- 类型定义优先使用 `interface`，联合类型使用 `type`

## React
- 优先使用函数组件 + Hooks
- 避免不必要的 re-render，合理使用 `useMemo` 和 `useCallback`
- 组件 Props 必须定义 TypeScript 接口
- 状态提升到最近的公共父组件

## Git
- Commit message 格式：`type(scope): description`
- type: feat, fix, refactor, docs, style, test, chore
- 每个 commit 只做一件事
