import groovy.json.JsonSlurper
import groovy.json.JsonOutput
import org.gradle.api.GradleException

// Executes the production whenReady closure itself; no Android plugin or task
// action is applied. All graph/task/property data is explicitly synthetic.
def source = new File(args[0]).getText('UTF-8')
def guard = source.substring(source.indexOf('gradle.taskGraph.whenReady'))
def cases = new JsonSlurper().parse(new File(args[1]))
def results = cases.collect { row ->
    def project = new Object()
    def graph = [allTasks:row.tasks.collect { [project:project, name:it] }]
    def binding = new Binding([
        project:project,
        gradle:[startParameter:[taskNames:row.requested], taskGraph:[whenReady:{ callback -> callback(graph) }]],
        findProperty:{ name -> row.properties[name] }
    ])
    def result = 'ALLOW'
    try { new GroovyShell(this.class.classLoader, binding).evaluate('import org.gradle.api.GradleException\n' + guard) }
    catch (GradleException error) { result = error.message }
    [name:row.name, expected:row.expected, result:result]
}
println JsonOutput.toJson(results)
if (results.any { it.result != it.expected }) System.exit(1)
