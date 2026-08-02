// HttpError 是我们自定义的“业务错误”类型。
// 前端类比：就像前端约定好的 { code, message } 错误对象，
// 但这里用 class 继承 Error，可以在任何 service 里 throw，
// 再由统一错误中间件集中转成 HTTP 响应。
// 真实作用：让业务代码只关心“发生了什么错”（如邮箱已注册），
// 不用在每个路由里手写 res.status(409).json(...)，把 HTTP 细节收敛到一处。

export class HttpError extends Error {
  // status 是要返回给前端的 HTTP 状态码，如 400/401/409。
  status: number;
  // code 是给前端做逻辑判断用的稳定错误码字符串，不随文案变化。
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    // 修正原型链，保证 instanceof HttpError 在编译到 ES 后仍然成立（TS 继承内置类的已知坑）。
    Object.setPrototypeOf(this, HttpError.prototype);
  }
}

// 下面几个是常用错误的快捷构造函数，语义更清晰，调用处一行就能 throw。

// 400：请求参数不合法（一般由 zod 校验失败触发）。
export const badRequest = (message = "请求参数不合法", code = "bad_request") =>
  new HttpError(400, code, message);

// 401：未登录或登录态失效。
export const unauthorized = (message = "未登录或登录态已失效", code = "unauthorized") =>
  new HttpError(401, code, message);

// 403：已登录但没权限（如改别人的数据）。M2 暂时用不到，M3 数据归属校验会用。
export const forbidden = (message = "没有操作权限", code = "forbidden") =>
  new HttpError(403, code, message);

// 404：资源不存在。
export const notFound = (message = "资源不存在", code = "not_found") =>
  new HttpError(404, code, message);

// 409：资源冲突，如邮箱已被注册。
export const conflict = (message = "资源冲突", code = "conflict") =>
  new HttpError(409, code, message);
