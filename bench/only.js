// Bench only: leaves the tools named in `keep`, so an arm cannot edit another way.
// `note` is added to the description of the edit tools. List it after hashline-edit, which reads the tool list to spot read-only agents.
export default {
  id: 'bench-only',
  async setup(ctx) {
    await ctx.session.hook('context', (event) => {
      for (const name of ['edit', 'hashline_edit']) if (ctx.options.note && event.tools?.[name]) event.tools[name].description += ctx.options.note
      for (const name of Object.keys(event.tools ?? {})) if (!ctx.options.keep.includes(name)) delete event.tools[name]
    })
  },
}
